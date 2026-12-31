"""Comando `transcribir-voz`: un borrador de la letra a partir de la voz separada (ADR 0047).

Entrada: `{entrada, modelo_dir, dispositivo, idioma, tramos?, palabras?}` (`idioma` nulo =
detectarlo). Resultado: `{idioma, seguridad_idioma, lineas: [{texto, inicio_ms, fin_ms, dudosa}]}`.
Los tiempos son aproximados: los finos los pone `alinear-letra`. `dudosa` marca lo que conviene
escuchar. Con `tramos` (`[[desde, hasta], …]` en ms) solo se escuchan esos, cada línea dice el suyo
(`tramo`) y puede no haber ninguna. Con `palabras: true` se añade `palabras: [{texto, inicio_ms,
fin_ms, seguridad}]`, la segunda escucha con la que se comparan los tiempos (ADR 0049).
"""

from __future__ import annotations

import os
import re
import time
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

from . import protocolo
from .alineacion import PASO_MS, nivel_db, tramos_con_voz
from .argumentos_separar import DISPOSITIVOS, _claves, _opcion, _ruta
from .errores import ArgumentosNoValidos, ErrorWorker
from .fonemas import VOCES
from .voz_audio import FS, leer_voz

MAX_CARACTERES = 42
#: Una pausa así entre palabras empieza línea nueva.
PAUSA_S = 0.7
#: Un hueco sin letra de este largo, con al menos `VOZ_EN_HUECO_S` de voz, se vuelve a escuchar.
HUECO_S = 3.0
VOZ_EN_HUECO_S = 2.0
MARGEN_S = 0.3
SEGURIDAD_MINIMA = 0.5
FRAGMENTOS_IDIOMA = 5
#: Más repeticiones seguidas de lo mismo son un bucle del modelo, no un estribillo.
REPETICIONES_MAXIMAS = 4
MAX_TRAMOS = 500
#: Lo que el modelo escribe donde nadie canta: despedidas y créditos de los videos con que aprendió.
INVENTADAS = re.compile(
    r"suscr[ií]b|gracias por ver|subt[ií]tulos|amara\.org|dale (a )?like|subscribe"
    r"|thanks? (you )?for watching|subtitles by|captions by|legendas? (por|pela)"
    r"|inscreva-se|obrigad[oa] por assistir",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class PalabraOida:
    texto: str
    inicio: float
    fin: float
    seguridad: float
    #: Primera palabra de un segmento del modelo: suele ser un verso nuevo.
    abre: bool = False


def huecos(palabras: list[PalabraOida], suena: np.ndarray) -> list[tuple[float, float]]:
    paso = PASO_MS / 1000
    limites = [0.0, *(p.fin for p in palabras)], [*(p.inicio for p in palabras), len(suena) * paso]
    return [
        (a, b)
        for a, b in zip(*limites, strict=True)
        if b - a >= HUECO_S and suena[int(a / paso) : int(b / paso)].sum() * paso >= VOZ_EN_HUECO_S
    ]


def en_lineas(palabras: Iterable[PalabraOida]) -> list[dict[str, Any]]:
    """Agrupa las palabras en versos cortos: por segmento, por pausa, por signo o por largo."""
    lineas: list[list[PalabraOida]] = []
    for p in palabras:
        actual = lineas[-1] if lineas else None
        largo = sum(len(x.texto) + 1 for x in actual) if actual else 0
        if (
            actual is None
            or p.abre
            or p.inicio - actual[-1].fin >= PAUSA_S
            or largo + len(p.texto) > MAX_CARACTERES
            or (actual[-1].texto[-1] in ".?!…" and largo >= MAX_CARACTERES // 3)
        ):
            lineas.append([p])
        else:
            actual.append(p)
    salida: list[dict[str, Any]] = []
    for linea in lineas:
        texto = " ".join(p.texto for p in linea).strip().rstrip(".,;")
        if not any(c.isalnum() for c in texto):
            continue
        texto = texto[0].upper() + texto[1:]
        previas = [x["texto"].lower() for x in salida[-REPETICIONES_MAXIMAS:]]
        if len(previas) == REPETICIONES_MAXIMAS and set(previas) == {texto.lower()}:
            continue
        salida.append(
            {
                "texto": texto,
                "inicio_ms": round(float(linea[0].inicio) * 1000),
                "fin_ms": round(float(linea[-1].fin) * 1000),
                "dudosa": bool(sum(p.seguridad for p in linea) < SEGURIDAD_MINIMA * len(linea)),
            }
        )
    return salida


def en_tramos(
    escuchadas: list[tuple[int, list[PalabraOida]]], tramos: list[list[int]]
) -> list[dict[str, Any]]:
    """Lo oído en cada tramo, en versos, sin lo que se sale de él ni las frases inventadas."""
    salida = []
    for i, palabras in escuchadas:
        desde, hasta = (ms / 1000 for ms in tramos[i])
        dentro = [
            p for p in palabras if desde - MARGEN_S <= (p.inicio + p.fin) / 2 <= hasta + MARGEN_S
        ]
        salida += [
            {**x, "tramo": i} for x in en_lineas(dentro) if not INVENTADAS.search(x["texto"])
        ]
    return salida


def _tramos(v: Any) -> list[list[int]]:
    if (
        not isinstance(v, list)
        or not 0 < len(v) <= MAX_TRAMOS
        or not all(
            isinstance(t, list)
            and len(t) == 2
            and all(type(ms) is int for ms in t)
            and 0 <= t[0] < t[1]
            for t in v
        )
    ):
        raise ArgumentosNoValidos("'tramos' debe ser una lista de [desde, hasta]")
    return v


def _escuchar(
    modelo: Any, audio: np.ndarray, idioma: str, desde: float = 0.0, al_avanzar: Any = None
) -> list[PalabraOida]:
    segmentos, _ = modelo.transcribe(
        audio,
        language=idioma,
        beam_size=5,
        word_timestamps=True,
        condition_on_previous_text=False,
    )
    salida: list[PalabraOida] = []
    for s in segmentos:
        if al_avanzar:
            al_avanzar(min(1.0, s.end * FS / len(audio)))
        if s.no_speech_prob > 0.6 and s.avg_logprob < -1:
            continue
        for i, p in enumerate(s.words or []):
            if texto := p.word.strip():
                salida.append(
                    PalabraOida(texto, p.start + desde, p.end + desde, p.probability, i == 0)
                )
    return salida


def _detectar_idioma(modelo: Any, audio: np.ndarray) -> tuple[str, float]:
    """Suma lo que dicen los fragmentos con más voz: uno solo se equivoca con un estribillo."""
    largo = 30 * FS
    trozos = [audio[i : i + largo] for i in range(0, max(1, len(audio) - largo // 2), largo)]
    trozos.sort(key=lambda t: -float(np.mean(t**2)))
    suma = dict.fromkeys(VOCES, 0.0)
    for t in trozos[:FRAGMENTOS_IDIOMA]:
        for i, p in modelo.detect_language(t)[2]:
            if i in suma:
                suma[i] += p
    idioma = max(suma, key=lambda i: suma[i])
    return idioma, suma[idioma] / max(sum(suma.values()), 1e-9)


def _cargar(carpeta: Path, dispositivo: str) -> Any:
    if not (carpeta / "model.bin").is_file():
        raise ErrorWorker("MODELO_NO_DISPONIBLE", "Falta el modelo para escribir la letra")
    try:
        import torch

        # CTranslate2 usa las bibliotecas de CUDA que ya trae PyTorch.
        if os.name == "nt":
            os.add_dll_directory(str(Path(torch.__file__).parent / "lib"))
        from faster_whisper import WhisperModel
    except ImportError as e:
        raise ErrorWorker("RUNTIME_NO_DISPONIBLE", f"Falta un componente: {e.name}") from e
    return WhisperModel(
        str(carpeta),
        device=dispositivo,
        compute_type="float16" if dispositivo == "cuda" else "int8",
        local_files_only=True,
    )


def transcribir_voz(args: dict[str, Any]) -> None:
    opcionales = {"tramos", "palabras"} & args.keys() if isinstance(args, dict) else set()
    a = _claves(args, "args", {"entrada", "modelo_dir", "dispositivo", "idioma"} | opcionales)
    tramos = _tramos(a["tramos"]) if "tramos" in a else None
    entrada = Path(_ruta(a["entrada"], "entrada"))
    carpeta = Path(_ruta(a["modelo_dir"], "modelo_dir"))
    dispositivo = _opcion(a["dispositivo"], "dispositivo", DISPOSITIVOS)
    idioma = a["idioma"] and _opcion(a["idioma"], "idioma", tuple(VOCES))
    inicio = time.monotonic()
    protocolo.progreso("preparando", None)
    audio = leer_voz(entrada)
    protocolo.progreso("cargando_modelo", None)
    try:
        modelo = _cargar(carpeta, dispositivo)
        seguridad = 1.0
        if not idioma:
            idioma, seguridad = _detectar_idioma(modelo, audio)
        protocolo.progreso("escuchando", 0)

        def trozo(desde: float, hasta: float) -> list[PalabraOida]:
            a0 = max(0.0, desde - MARGEN_S)
            return _escuchar(modelo, audio[int(a0 * FS) : int((hasta + MARGEN_S) * FS)], idioma, a0)

        if tramos is not None:
            escuchadas = []
            for i, (desde_ms, hasta_ms) in enumerate(tramos):
                if desde_ms * FS // 1000 < len(audio):
                    escuchadas.append((i, trozo(desde_ms / 1000, hasta_ms / 1000)))
                protocolo.progreso("escuchando", (i + 1) / len(tramos))
        else:
            palabras = _escuchar(
                modelo,
                audio,
                idioma,
                al_avanzar=lambda v: protocolo.progreso("escuchando", v * 0.9),
            )
            palabras.sort(key=lambda p: p.inicio)
            for desde, hasta in huecos(palabras, tramos_con_voz(nivel_db(audio))):
                palabras += [
                    p
                    for p in trozo(desde, hasta)
                    if p.inicio >= desde - 0.05 and p.fin <= hasta + 0.05
                ]
    except RuntimeError as e:
        if "out of memory" in str(e).lower():
            raise ErrorWorker("MEMORIA_INSUFICIENTE", "No hay memoria suficiente", True) from e
        raise
    extra: dict[str, Any] = {}
    if tramos is not None:
        lineas = en_tramos(escuchadas, tramos)
    else:
        palabras.sort(key=lambda p: p.inicio)
        lineas = en_lineas(palabras)
        if not lineas:
            raise ErrorWorker("LETRA_NO_ENCONTRADA", "No se entendió ninguna palabra")
        if a.get("palabras") is True:
            extra["palabras"] = [
                {
                    "texto": p.texto,
                    "inicio_ms": round(float(p.inicio) * 1000),
                    "fin_ms": round(float(p.fin) * 1000),
                    "seguridad": round(float(p.seguridad), 3),
                }
                for p in palabras
            ]
    protocolo.resultado(
        {
            "idioma": idioma,
            "seguridad_idioma": round(float(seguridad), 3),
            "lineas": lineas,
            **extra,
            "segundos": round(time.monotonic() - inicio, 2),
        }
    )
