"""Codificadores AV1 y VP9 de la tarjeta gráfica (ADR 0050): detección por prueba real y opciones.

Que la rueda de PyAV traiga un codificador no dice que el equipo lo tenga: se codifican unos
fotogramas, se vuelven a leer y se comprueba que estén todos, a su medida y sin estropear. Nunca
H.264 ni HEVC: los formatos libres siguen siendo libres.
"""

from __future__ import annotations

import platform
from fractions import Fraction
from pathlib import Path
from typing import Any

from . import protocolo
from .errores import ErrorWorker

# formato -> codificadores por orden de preferencia: NVIDIA, AMD e Intel.
CANDIDATOS = {
    "mkv_av1": ("av1_nvenc", "av1_amf", "av1_qsv"),
    "webm_vp9": ("vp9_qsv",),
}
# Con 1080 líneas falla el hardware que solo admite múltiplos de 16.
MEDIDAS = ((1920, 1080), (3840, 2160))
FOTOGRAMAS_PRUEBA = 6
PSNR_MINIMO = 35.0
# Subirlo repite la prueba en todos los equipos.
VERSION_PRUEBA = 1


def pix_fmt(codec: str) -> str:
    return "yuv420p" if codec == "av1_nvenc" else "nv12"


def opciones(codec: str, crf: int) -> dict[str, str]:
    """Calidad constante equivalente a la del codificador por software con ese CRF.

    Solo la de NVIDIA está medida; las de AMD e Intel son la mejor aproximación (ADR 0050).
    """
    if codec == "av1_nvenc":
        return {"preset": "p5", "tune": "hq", "rc": "vbr", "cq": str(crf + 5), "b": "0"}
    if codec == "av1_amf":
        qp = str(min(255, crf * 3))  # escala de 0 a 255
        return {"quality": "quality", "rc": "cqp", "qp_i": qp, "qp_p": qp}
    return {"preset": "medium", "global_quality": str(crf), "bf": "0"}


def _controladores_windows() -> list[str]:
    import winreg

    clase = r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}"
    salida = []
    with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, clase) as raiz:
        for i in range(winreg.QueryInfoKey(raiz)[0]):
            try:
                with winreg.OpenKey(raiz, winreg.EnumKey(raiz, i)) as k:
                    nombre = winreg.QueryValueEx(k, "DriverDesc")[0]
                    salida.append(f"{nombre} {winreg.QueryValueEx(k, 'DriverVersion')[0]}")
            except OSError:
                continue  # «Properties» no se deja leer
    return sorted(salida)


def _controladores_linux() -> list[str]:
    salida = [platform.release()]
    nvidia = Path("/proc/driver/nvidia/version")
    if nvidia.exists():
        salida.append(nvidia.read_text(encoding="utf-8", errors="replace").splitlines()[0])
    for tarjeta in sorted(Path("/sys/class/drm").glob("card[0-9]*/device/uevent")):
        salida.append(tarjeta.read_text(encoding="utf-8", errors="replace"))
    return salida


def clave_del_equipo() -> str | None:
    """Cambia con la tarjeta, su controlador, PyAV o esta prueba; `None` si no se puede saber."""
    import av

    try:
        sistema = platform.system()
        if sistema == "Windows":
            controladores = _controladores_windows()
        elif sistema == "Linux":
            controladores = _controladores_linux()
        else:
            return None
    except (OSError, IndexError):
        return None
    return "|".join([str(VERSION_PRUEBA), av.__version__, *controladores])


def _imagen(ancho: int, alto: int, n: int):
    """Barras de contraste alto que se mueven, como un texto: gris de 8 bits."""
    import numpy as np

    y, x = np.ogrid[:alto, :ancho]
    fondo = 40 + (x * 40 // ancho + y * 40 // alto)
    barras = ((x + n * 8) // 32 + y // 48) % 5 == 0
    return np.where(barras, 230, fondo).astype(np.uint8)


def _prueba(codec: str, ancho: int, alto: int) -> str | None:
    """Codifica y vuelve a leer unos fotogramas; el motivo del fallo o `None` si todo va bien."""
    import av
    import numpy as np

    ctx = av.CodecContext.create(codec, "w")
    ctx.width, ctx.height = ancho, alto
    ctx.pix_fmt = pix_fmt(codec)
    ctx.time_base = Fraction(1, 60)
    ctx.framerate = Fraction(60)
    ctx.options = opciones(codec, 32)
    paquetes = []
    for n in range(FOTOGRAMAS_PRUEBA):
        gris = av.VideoFrame.from_ndarray(_imagen(ancho, alto, n), format="gray")
        trama = gris.reformat(format=ctx.pix_fmt, src_color_range="JPEG", dst_color_range="JPEG")
        trama.pts = n
        paquetes += ctx.encode(trama)
    paquetes += ctx.encode(None)

    lector = av.CodecContext.create("vp9" if codec.startswith("vp9") else "libdav1d", "r")
    leidas = []
    for datos in [*(bytes(p) for p in paquetes), None]:
        leidas += lector.decode(av.Packet(datos) if datos else None)
    if len(leidas) != FOTOGRAMAS_PRUEBA:
        return f"{len(leidas)} de {FOTOGRAMAS_PRUEBA} fotogramas"
    for n, trama in enumerate(leidas):
        if (trama.width, trama.height) != (ancho, alto):
            return f"mide {trama.width}x{trama.height}"
        plano = trama.planes[0]
        visto = np.frombuffer(plano, np.uint8).reshape(-1, plano.line_size)[:alto, :ancho]
        error = float(np.mean((visto.astype(np.int32) - _imagen(ancho, alto, n)) ** 2))
        psnr = 10 * np.log10(255**2 / max(error, 1e-6))
        if psnr < PSNR_MINIMO:
            return f"calidad de {psnr:.1f} dB en el fotograma {n}"
    return None


def funciona(codec: str) -> bool:
    for ancho, alto in MEDIDAS:
        try:
            fallo = _prueba(codec, ancho, alto)
        except Exception as e:
            fallo = f"{type(e).__name__}: {e}"
        if fallo:
            protocolo.log("info", f"{codec} a {ancho}x{alto}: {fallo}")
            return False
    return True


def codificadores_graficos(args: dict[str, Any]) -> None:
    """Comando `codificadores-graficos`: `{clave, codificadores: {formato: nombre | null}}`.

    `args.anterior` es el último resultado guardado: si la clave no ha cambiado, no se prueba nada.
    """
    try:
        import av  # noqa: F401
    except ImportError as e:
        raise ErrorWorker("RUNTIME_NO_DISPONIBLE", "El motor de audio no está instalado") from e
    clave = clave_del_equipo()
    anterior = args.get("anterior")
    if clave is not None and isinstance(anterior, dict) and anterior.get("clave") == clave:
        codificadores = anterior.get("codificadores")
        if isinstance(codificadores, dict) and all(
            codificadores.get(f) in (None, *c) for f, c in CANDIDATOS.items()
        ):
            protocolo.resultado(
                {
                    "clave": clave,
                    "codificadores": {f: codificadores.get(f) for f in CANDIDATOS},
                    "probado": False,
                }
            )
            return
    encontrados = {
        formato: next((c for c in candidatos if funciona(c)), None)
        for formato, candidatos in CANDIDATOS.items()
    }
    protocolo.resultado({"clave": clave, "codificadores": encontrados, "probado": True})
