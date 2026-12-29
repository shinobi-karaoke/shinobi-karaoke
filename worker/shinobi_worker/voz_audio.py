"""Audio de la pista de voz para los modelos: mono, float32, 16 kHz (ADR 0047)."""

from __future__ import annotations

from pathlib import Path

import av
import av.error
import numpy as np

from .errores import ArgumentosNoValidos, ErrorWorker

FS = 16000


def leer_voz(ruta: Path) -> np.ndarray:
    if not ruta.is_file():
        raise ArgumentosNoValidos("La pista de voz no existe")
    trozos: list[np.ndarray] = []
    try:
        with ruta.open("rb") as f, av.open(f) as contenedor:
            convertir = av.AudioResampler(format="flt", layout="mono", rate=FS)
            for trama in contenedor.decode(contenedor.streams.audio[0]):
                trozos += [t.to_ndarray()[0] for t in convertir.resample(trama)]
            trozos += [t.to_ndarray()[0] for t in convertir.resample(None)]
    except (av.error.FFmpegError, IndexError) as e:
        raise ErrorWorker("FORMATO_NO_SOPORTADO", "La voz no es un audio legible") from e
    if not trozos:
        raise ErrorWorker("FORMATO_NO_SOPORTADO", "La pista de voz no contiene muestras")
    return np.concatenate(trozos).astype(np.float32, copy=False)
