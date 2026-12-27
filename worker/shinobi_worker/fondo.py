"""Imagen o video de fondo (ADR 0036): comando `importar-fondo`.

La imagen se guarda en JPEG y el video en WebM VP9 sin audio, con FPS constantes y un fotograma
completo cada segundo, para que buscar un instante sea rápido y exacto.
"""

from __future__ import annotations

import errno
import hashlib
import math
from collections.abc import Callable
from fractions import Fraction
from pathlib import Path
from typing import Any

import av
import av.error
import numpy as np
from av.codec.context import Flags

from . import protocolo
from .errores import ArgumentosNoValidos, ErrorWorker

EXTENSIONES_IMAGEN = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
EXTENSIONES_VIDEO = {".mp4", ".m4v", ".mov", ".webm", ".mkv"}
IMAGEN_MAXIMA = (3840, 2160)
VIDEO_MAXIMO = (1920, 1080)
FPS_MAXIMO = Fraction(30)
DURACION_MAXIMA_S = 600
DURACION_CANCION_MAXIMA_S = 1200
#: WebM y Matroska guardan los tiempos redondeados al milisegundo.
_REDONDEO_S = 0.002
_CALIDAD_JPEG = 3 * 118  # qscale 3 en unidades lambda
#: Tope del video: unos 75 MB en 4 minutos; con imágenes sencillas ocupa mucho menos.
BIT_RATE_MAXIMO = 2_500_000
_OPCIONES_VP9 = {"deadline": "realtime", "cpu-used": "6", "crf": "33", "row-mt": "1"}


def medidas(ancho: int, alto: int, maximo: tuple[int, int]) -> tuple[int, int]:
    """Medidas pares que caben en `maximo` sin ampliar ni deformar."""
    escala = min(1.0, maximo[0] / ancho, maximo[1] / alto)
    return tuple(max(2, round(v * escala) // 2 * 2) for v in (ancho, alto))  # type: ignore[return-value]


def _derecha(trama: av.VideoFrame) -> av.VideoFrame:
    """Aplica el giro que guardan los teléfonos en vez de girar los píxeles."""
    giros = round(trama.rotation / 90) % 4
    if not giros:
        return trama
    girada = np.ascontiguousarray(np.rot90(trama.to_ndarray(format="rgb24"), giros))
    return av.VideoFrame.from_ndarray(girada, format="rgb24")


def _imagen(entrada: Path, salida: Path) -> dict[str, Any]:
    with entrada.open("rb") as f, av.open(f) as contenedor:
        trama = _derecha(next(contenedor.decode(contenedor.streams.video[0])))
    ancho, alto = medidas(trama.width, trama.height, IMAGEN_MAXIMA)
    trama = trama.reformat(width=ancho, height=alto, format="yuvj420p")
    trama.pts, trama.time_base = 0, Fraction(1, 1)
    ctx = av.CodecContext.create("mjpeg", "w")
    ctx.width, ctx.height, ctx.pix_fmt, ctx.time_base = ancho, alto, "yuvj420p", Fraction(1, 1)
    ctx.flags |= Flags.qscale
    ctx.global_quality = _CALIDAD_JPEG
    salida.write_bytes(b"".join(bytes(p) for p in [*ctx.encode(trama), *ctx.encode(None)]))
    return {"tipo": "imagen", "ancho": ancho, "alto": alto, "duracion_ms": None, "fps": None}


def _video(entrada: Path, salida: Path, exacta_s: float | None = None) -> dict[str, Any]:
    """Con `exacta_s`, el video dura eso: se corta o se queda en su último fotograma."""
    with entrada.open("rb") as f, av.open(f) as origen, av.open(str(salida), "w") as destino:
        pista = origen.streams.video[0]
        pista.thread_type = "AUTO"
        media = pista.average_rate or FPS_MAXIMO
        fps = min(FPS_MAXIMO, Fraction(media)).limit_denominator(1001)
        maxima_s = exacta_s or DURACION_MAXIMA_S
        limite = math.ceil(maxima_s * fps)
        total_s = min(maxima_s, (origen.duration or 0) / av.time_base) or None
        video = None
        previa: av.VideoFrame | None = None
        inicio = fin_s = 0.0
        n = 0
        avisado = -1

        def emitir(trama: av.VideoFrame, hasta_s: float) -> None:
            """Repite `trama` en cada instante de la rejilla anterior a `hasta_s`."""
            nonlocal n, video, avisado
            if n >= limite or n / fps >= hasta_s - _REDONDEO_S:
                return
            trama = _derecha(trama)
            if video is None:
                video = destino.add_stream("libvpx-vp9", rate=fps, options=_OPCIONES_VP9)
                video.width, video.height = medidas(trama.width, trama.height, VIDEO_MAXIMO)
                video.pix_fmt, video.bit_rate = "yuv420p", BIT_RATE_MAXIMO
                video.gop_size = max(1, round(fps))
                video.codec_context.thread_count = 0
            lista = trama.reformat(width=video.width, height=video.height, format="yuv420p")
            while n < limite and n / fps < hasta_s - _REDONDEO_S:
                lista.pts, lista.time_base = n, 1 / fps
                lista.pict_type = 0
                destino.mux(video.encode(lista))
                n += 1
            if total_s and int(100 * n / fps / total_s) != avisado:
                avisado = int(100 * n / fps / total_s)
                protocolo.progreso("convirtiendo", min(1.0, avisado / 100))

        for trama in origen.decode(pista):
            if trama.time is None:
                continue
            if previa is None:
                inicio = trama.time
            else:
                emitir(previa, trama.time - inicio)
            fin_s = trama.time - inicio + float(1 / Fraction(media))
            previa = trama
            if n >= limite:
                break
        if previa is None:
            raise ErrorWorker("FORMATO_NO_SOPORTADO", "El video no tiene imágenes")
        emitir(previa, exacta_s or fin_s)
        assert video is not None
        destino.mux(video.encode(None))
        ancho, alto = video.width, video.height
    return {
        "tipo": "video",
        "ancho": ancho,
        "alto": alto,
        "duracion_ms": round(1000 * n / fps),
        "fps": float(fps),
    }


def video_de_cancion(entrada: Path, carpeta: Path, duracion_ms: int) -> dict[str, Any]:
    """Imagen de un video que se añade como canción (ADR 0037): `<carpeta>/fuente/video.webm`.

    Dura lo mismo que el audio, para que no vuelva a empezar antes de que acabe la canción.
    `id` es el SHA-256 del original y esa duración.
    """
    if duracion_ms > 1000 * DURACION_CANCION_MAXIMA_S:
        raise ErrorWorker("FORMATO_NO_SOPORTADO", "El video dura más de 20 minutos")
    salida = carpeta / "fuente" / "video.webm"
    protocolo.progreso("convirtiendo", None)
    datos = _convertir(entrada, salida, lambda e, s: _video(e, s, duracion_ms / 1000))
    with entrada.open("rb") as f:
        huella = hashlib.file_digest(f, "sha256")
    huella.update(f"|{duracion_ms}".encode())
    return {"id": huella.hexdigest(), "fps": datos["fps"], "duracion_ms": datos["duracion_ms"]}


def _convertir(
    entrada: Path, salida: Path, convertir: Callable[[Path, Path], dict[str, Any]]
) -> dict[str, Any]:
    try:
        return convertir(entrada, salida)
    except BaseException as e:
        salida.unlink(missing_ok=True)
        if isinstance(e, OSError) and e.errno == errno.ENOSPC:
            raise ErrorWorker("SIN_ESPACIO", "No queda espacio en disco para el video") from e
        if isinstance(e, (av.error.FFmpegError, IndexError, StopIteration)):
            raise ErrorWorker("FORMATO_NO_SOPORTADO", "No se pudo leer la imagen o el video") from e
        raise


def importar_fondo(args: dict[str, Any]) -> None:
    """`{entrada, salida}`: `salida` sin extensión; se añade `.jpg` o `.webm`."""
    if not all(isinstance(args.get(k), str) and args[k] for k in ("entrada", "salida")):
        raise ArgumentosNoValidos("Hacen falta 'entrada' y 'salida'")
    entrada = Path(args["entrada"])
    if not entrada.is_file():
        raise ArgumentosNoValidos("El archivo de entrada no existe")
    extension = entrada.suffix.lower()
    if extension in EXTENSIONES_IMAGEN:
        salida, convertir = Path(args["salida"] + ".jpg"), _imagen
    elif extension in EXTENSIONES_VIDEO:
        salida, convertir = Path(args["salida"] + ".webm"), _video
    else:
        raise ErrorWorker("FORMATO_NO_SOPORTADO", "El archivo no es una imagen o un video admitido")
    protocolo.progreso("convirtiendo", None)
    datos = _convertir(entrada, salida, convertir)
    protocolo.resultado({**datos, "archivo": salida.name, "bytes": salida.stat().st_size})
