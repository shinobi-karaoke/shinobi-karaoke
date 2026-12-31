"""Comando `alinear-letra`: cuándo se canta cada palabra (ADR 0028 y ADR 0047).

Entrada: `{entrada, modelo_dir, dispositivo, lineas: [{id, idioma, palabras: [str], desde_ms?}]}`,
en el orden en que se cantan. `desde_ms` es un inicio puesto a mano, al que se ciñe esa línea.
Resultado: `{lineas: [{id, inicio_ms, fin_ms, confianza, palabras: [{inicio_ms, fin_ms, confianza}
| null]}]}`. Una palabra sin sonido (un signo) es `null`.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

import numpy as np

from . import protocolo
from .argumentos_separar import DISPOSITIVOS, _claves, _opcion, _ruta
from .errores import ArgumentosNoValidos, ErrorWorker
from .fonemas import VOCES, a_ids, crear_pronunciador, limpiar
from .voz_audio import FS, leer_voz

MAX_LINEAS = 2000
MAX_PALABRAS = 200

PASO_MS = 10
#: Entre líneas puede haber voz que no está en la letra: escucharla cuesta esto por trama. Con menos
#: se come palabras de verdad; con más, arrastra versos hasta ella. Medido quitando versos.
COSTE_SIN_LETRA = 1.0
#: Tras la última línea cuesta menos: un estribillo repetido se queda en su primera vez.
COSTE_SIN_LETRA_FINAL = 0.2
#: Margen alrededor de un inicio puesto a mano.
MARGEN_ANCLA_MS = 400
#: El final se alarga mientras la voz no cae estos dB por debajo del nivel de la última palabra…
CAIDA_DB = 18.0
ALARGUE_MAXIMO_MS = 3000
#: Por debajo del máximo de la palabra menos esto, es silencio.
SUENA_DB = 30.0
#: …y un silencio así de largo dentro de la última palabra la cierra ahí.
SILENCIO_MS = 400
#: La primera palabra de una línea que dura esto o más y tiene un silencio dentro se estiró hacia
#: atrás: empieza tras el silencio. Medido en 68 canciones (ADR 0051).
PRIMERA_LARGA_MS = 1500
#: Las de varias sílabas sueltas («oh-oh-oh») callan de verdad entre una y otra.
SILENCIO_SILABAS_MS = 1000
#: Una primera palabra de un instante, a esta distancia de la siguiente…
PRIMERA_SUELTA_MS = 40
HUECO_SUELTA_MS = 600
#: …cae sobre la cola del verso anterior si esa voz venía sonando desde antes que esto.
COLA_ANTERIOR_MS = 500


@dataclass(frozen=True)
class Palabra:
    inicio_ms: int
    fin_ms: int
    confianza: float


def viterbi(
    logp: np.ndarray,
    objetivo: list[int],
    blanco: int = 0,
    inicios: list[int] | None = None,
    anclas: dict[int, tuple[int, int]] | None = None,
) -> list[tuple[int, int, float]]:
    """Camino CTC más probable: por símbolo, `(primera trama, última + 1, confianza)`.

    `inicios`: símbolos que empiezan línea; delante de ellos y al final cabe voz sin letra.
    `anclas`: por símbolo, `(primera, última)` trama en la que puede empezar.
    """
    tramas, n = len(logp), len(objetivo)
    repetidos = sum(a == b for a, b in zip(objetivo, objetivo[1:], strict=False))
    if n == 0 or tramas < n + repetidos:
        raise ErrorWorker("AUDIO_DEMASIADO_CORTO", "La letra no cabe en la voz")
    estados = np.full(2 * n + 1, blanco)
    estados[1::2] = objetivo
    # De un símbolo se salta al siguiente sin pasar por el blanco solo si son distintos.
    salta = np.zeros(len(estados), bool)
    salta[3::2] = estados[3::2] != estados[1:-2:2]
    emision = logp[:, estados]
    if inicios:
        cualquiera = np.delete(logp, blanco, axis=1).max(1)
        huecos = [2 * i for i in inicios]
        emision[:, huecos] = np.maximum(emision[:, huecos], (cualquiera - COSTE_SIN_LETRA)[:, None])
        emision[:, -1] = np.maximum(emision[:, -1], cualquiera - COSTE_SIN_LETRA_FINAL)
    for i, (desde, hasta) in (anclas or {}).items():
        emision[: max(desde, 0), 2 * i + 1 :] = -np.inf
        emision[hasta + 1 :, : 2 * i + 1] = -np.inf
    d = np.full(len(estados), -np.inf, np.float32)
    d[:2] = emision[0, :2]
    vuelta = np.zeros((tramas, len(estados)), np.int8)
    for t in range(1, tramas):
        uno = np.concatenate(([-np.inf], d[:-1]))
        dos = np.where(salta, np.concatenate(([-np.inf, -np.inf], d[:-2])), -np.inf)
        opciones = np.stack((d, uno, dos))
        vuelta[t] = opciones.argmax(0)
        d = opciones.max(0) + emision[t]
    if not np.isfinite(d[-2:]).any():
        # Los inicios puestos a mano no dejan sitio a la letra: se escucha sin ellos.
        return viterbi(logp, objetivo, blanco, inicios)
    s = len(estados) - 1 if d[-1] >= d[-2] else len(estados) - 2
    camino = np.empty(tramas, int)
    for t in range(tramas - 1, -1, -1):
        camino[t] = s
        s -= int(vuelta[t, s])
    salida = []
    for i in range(n):
        tr = np.flatnonzero(camino == 2 * i + 1)
        conf = float(np.exp(logp[tr, objetivo[i]]).mean())
        salida.append((int(tr[0]), int(tr[-1]) + 1, conf))
    return salida


def nivel_db(audio: np.ndarray) -> np.ndarray:
    """Nivel de la voz cada 10 ms, suavizado a 50 ms."""
    h = FS * PASO_MS // 1000
    n = len(audio) // h
    rms = np.sqrt((audio[: n * h].reshape(n, h) ** 2).mean(1))
    return 20 * np.log10(np.convolve(rms, np.ones(5) / 5, "same") + 1e-7)


def tramos_con_voz(db: np.ndarray) -> np.ndarray:
    """Por cada 10 ms, si suena la voz (25 dB bajo su nivel fuerte)."""
    if len(db) == 0:
        return np.zeros(0, bool)
    return db > max(np.percentile(db, 95) - 25, -60)


def _entradas(suena: np.ndarray, a: int, b: int, silencio_ms: int) -> tuple[int, list[int]]:
    """Dónde empieza la voz que suena en `a` (-1 si ahí no suena) y dónde vuelve antes de `b`."""
    margen = 5  # La palabra puede empezar un instante antes que su sonido.
    empieza = -1
    if suena[a : a + margen].any():
        empieza = a + int(suena[a : a + margen].argmax())
        while empieza > 0 and suena[empieza - 1]:
            empieza -= 1
    vuelve, callada = [], 0
    for t in range(a, min(b, len(suena))):
        if not suena[t]:
            callada += 1
            continue
        if callada >= silencio_ms // PASO_MS:
            vuelve.append(t)
        callada = 0
    return empieza, vuelve


def corregir_primera(
    suena: np.ndarray, palabras: list[Palabra | None], textos_partidos: bool = False
) -> None:
    """Quita a la primera palabra el silencio o el solo que se comió por delante.

    `textos_partidos`: la palabra son sílabas sueltas, con silencios propios.
    """
    vivas = [i for i, p in enumerate(palabras) if p]
    if not vivas:
        return
    i = vivas[0]
    p = palabras[i]
    a, b = p.inicio_ms // PASO_MS, p.fin_ms // PASO_MS
    if p.fin_ms - p.inicio_ms >= PRIMERA_LARGA_MS:
        silencio = SILENCIO_SILABAS_MS if textos_partidos else SILENCIO_MS
        _, vuelve = _entradas(suena, a, b, silencio)
        if vuelve:
            palabras[i] = replace(p, inicio_ms=vuelve[-1] * PASO_MS)
        return
    if len(vivas) < 2 or p.fin_ms - p.inicio_ms > PRIMERA_SUELTA_MS:
        return
    sigue = palabras[vivas[1]].inicio_ms
    if sigue - p.fin_ms < HUECO_SUELTA_MS:
        return
    empieza, vuelve = _entradas(suena, a, sigue // PASO_MS, SILENCIO_MS)
    if vuelve and (empieza < 0 or p.inicio_ms - empieza * PASO_MS >= COLA_ANTERIOR_MS):
        palabras[i] = replace(p, inicio_ms=vuelve[-1] * PASO_MS, fin_ms=sigue)


def fin_de_linea(db: np.ndarray, ultima: Palabra, tope_ms: int) -> int:
    a, b = ultima.inicio_ms // PASO_MS, ultima.fin_ms // PASO_MS
    if a >= len(db) or b <= a:
        return min(ultima.fin_ms, tope_ms)
    # El silencio que haya dentro de la palabra no cuenta: si no, una muy estirada hunde el nivel.
    tramo = db[a : b + 1]
    umbral = np.percentile(tramo[tramo > tramo.max() - SUENA_DB], 90) - CAIDA_DB
    callada, sono = 0, False
    for t in range(a, min(b, len(db))):
        if db[t] > umbral:
            sono, callada = True, 0
            continue
        callada += 1
        if sono and callada >= SILENCIO_MS // PASO_MS:
            return min((t - callada + 1) * PASO_MS, tope_ms)
    limite = min(tope_ms // PASO_MS, b + ALARGUE_MAXIMO_MS // PASO_MS, len(db))
    while b < limite and db[b] > umbral:
        b += 1
    return min(max(b * PASO_MS, ultima.fin_ms), tope_ms)


def _validar(args: Any) -> tuple[Path, Path, str, list[dict[str, Any]]]:
    a = _claves(args, "args", {"entrada", "modelo_dir", "dispositivo", "lineas"})
    lineas = a["lineas"]
    if not isinstance(lineas, list) or not 0 < len(lineas) <= MAX_LINEAS:
        raise ArgumentosNoValidos("'lineas' debe ser una lista no vacia")
    for x in lineas:
        claves = {"id", "idioma", "palabras"}
        if isinstance(x, dict) and "desde_ms" in x:
            claves.add("desde_ms")
        x = _claves(x, "lineas[]", claves)
        desde = x.get("desde_ms", 0)
        if type(desde) is not int or desde < 0:
            raise ArgumentosNoValidos("'desde_ms' debe ser un entero positivo")
        _opcion(x["idioma"], "idioma", tuple(VOCES))
        p = x["palabras"]
        if (
            not isinstance(x["id"], str)
            or not isinstance(p, list)
            or len(p) > MAX_PALABRAS
            or not all(isinstance(w, str) for w in p)
        ):
            raise ArgumentosNoValidos("Linea no valida")
    return (
        Path(_ruta(a["entrada"], "entrada")),
        Path(_ruta(a["modelo_dir"], "modelo_dir")),
        _opcion(a["dispositivo"], "dispositivo", DISPOSITIVOS),
        lineas,
    )


def montar(
    logp: np.ndarray,
    db: np.ndarray,
    ids: list[list[list[int]]],
    ms_por_trama: int,
    desde: list[int | None] | None = None,
    partidas: list[bool] | None = None,
) -> list[dict[str, Any]]:
    """De los símbolos por línea y palabra a los tiempos (pura; sin modelo).

    `partidas`: por línea, si su primera palabra son sílabas sueltas («oh-oh»).
    """
    objetivo: list[int] = []
    inicios: list[int] = []
    anclas: dict[int, tuple[int, int]] = {}
    for linea, ms in zip(ids, desde or [None] * len(ids), strict=True):
        simbolos = [s for palabra in linea for s in palabra]
        if not simbolos:
            continue
        if ms is not None and ms // ms_por_trama < len(logp):
            anclas[len(objetivo)] = (
                (ms - MARGEN_ANCLA_MS) // ms_por_trama,
                (ms + MARGEN_ANCLA_MS) // ms_por_trama,
            )
        inicios.append(len(objetivo))
        objetivo += simbolos
    camino = iter(viterbi(logp, objetivo, inicios=inicios, anclas=anclas))
    lineas: list[list[Palabra | None]] = []
    for linea in ids:
        palabras: list[Palabra | None] = []
        for simbolos in linea:
            tr = [next(camino) for _ in simbolos]
            palabras.append(
                Palabra(
                    tr[0][0] * ms_por_trama,
                    tr[-1][1] * ms_por_trama,
                    round(sum(x[2] for x in tr) / len(tr), 3),
                )
                if tr
                else None
            )
        lineas.append(palabras)
    suena = tramos_con_voz(db)
    fijas = desde or [None] * len(ids)
    for palabras, ms, partida in zip(lineas, fijas, partidas or [False] * len(ids), strict=True):
        if ms is None:  # El inicio puesto a mano no se mueve.
            corregir_primera(suena, palabras, partida)
    salida: list[dict[str, Any]] = []
    tope = len(db) * PASO_MS
    for palabras in reversed(lineas):
        vivas = [p for p in palabras if p]
        if not vivas:
            salida.append({"inicio_ms": None, "fin_ms": None, "confianza": None})
        else:
            fin = fin_de_linea(db, vivas[-1], tope)
            tope = vivas[0].inicio_ms
            salida.append(
                {
                    "inicio_ms": vivas[0].inicio_ms,
                    "fin_ms": fin,
                    "confianza": round(sum(p.confianza for p in vivas) / len(vivas), 3),
                }
            )
        salida[-1]["palabras"] = [
            p and {"inicio_ms": p.inicio_ms, "fin_ms": p.fin_ms, "confianza": p.confianza}
            for p in palabras
        ]
    return salida[::-1]


def alinear_letra(args: dict[str, Any]) -> None:
    entrada, carpeta, dispositivo, lineas = _validar(args)
    inicio = time.monotonic()
    protocolo.progreso("preparando", None)
    pronunciar = crear_pronunciador()
    audio = leer_voz(entrada)
    try:
        import torch

        from .modelo_fonemas import MS_POR_TRAMA, ModeloFonemas
    except ImportError as e:
        raise ErrorWorker("RUNTIME_NO_DISPONIBLE", f"Falta un componente: {e.name}") from e
    protocolo.progreso("cargando_modelo", None)
    try:
        modelo = ModeloFonemas(carpeta, dispositivo)
        ids = [
            [
                a_ids(pronunciar(limpia, x["idioma"]), modelo.vocabulario)
                if (limpia := limpiar(p))
                else []
                for p in x["palabras"]
            ]
            for x in lineas
        ]
        if not any(s for linea in ids for s in linea):
            raise ArgumentosNoValidos("La letra no tiene palabras que se puedan escuchar")
        logp = modelo.probabilidades(audio, lambda v: protocolo.progreso("escuchando", v))
    except (torch.OutOfMemoryError, MemoryError) as e:
        raise ErrorWorker("MEMORIA_INSUFICIENTE", "No hay memoria suficiente", True) from e
    protocolo.progreso("sincronizando", None)
    desde = [x.get("desde_ms") for x in lineas]
    # Su primera palabra con sonido, como «oh-oh».
    partidas = [
        "-" in next((p for p, s in zip(x["palabras"], linea, strict=True) if s), "").strip("-")
        for x, linea in zip(lineas, ids, strict=True)
    ]
    r = montar(logp, nivel_db(audio), ids, MS_POR_TRAMA, desde, partidas)
    protocolo.resultado(
        {
            "lineas": [{"id": x["id"], **y} for x, y in zip(lineas, r, strict=True)],
            "segundos": round(time.monotonic() - inicio, 2),
        }
    )
