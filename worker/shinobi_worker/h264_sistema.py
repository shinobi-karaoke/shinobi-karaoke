"""MP4 con los códecs del equipo (ADR 0041): la tarjeta gráfica o Windows codifican, nunca la app.

La rueda de PyAV también trae `libx264` y un codificador AAC propio. No se usan a propósito: si el
equipo no aporta los suyos, el formato no está disponible.
"""

from __future__ import annotations

from fractions import Fraction

AUDIO = "aac_mf"
# Por orden de preferencia: NVIDIA y AMD a través de su controlador; después, el de Windows.
CANDIDATOS = ("h264_nvenc", "h264_amf", "h264_mf")


def pix_fmt(codec: str) -> str:
    return "yuv420p" if codec == "h264_nvenc" else "nv12"


def opciones(codec: str, crf: int) -> dict[str, str]:
    """Calidad constante equivalente en cada codificador."""
    if codec == "h264_nvenc":
        return {
            "preset": "p5",
            "tune": "hq",
            "profile": "high",
            "rc": "vbr",
            "cq": str(crf),
            "b": "0",
            "bf": "0",
        }
    if codec == "h264_amf":
        return {
            "quality": "quality",
            "profile": "high",
            "rc": "cqp",
            "qp_i": str(crf),
            "qp_p": str(crf),
            "bf": "0",
        }
    return {"hw_encoding": "0", "rate_control": "quality", "quality": str(max(1, 100 - crf))}


def _codifica(codec: str, ancho: int, alto: int, fps: int) -> bool:
    """Codifica un fotograma de verdad: que el codificador exista no dice que el equipo lo tenga."""
    import av

    try:
        ctx = av.CodecContext.create(codec, "w")
        ctx.width, ctx.height = ancho, alto
        ctx.pix_fmt = pix_fmt(codec)
        ctx.time_base = Fraction(1, fps)
        ctx.framerate = Fraction(fps)
        ctx.options = opciones(codec, 23)
        trama = av.VideoFrame(ancho, alto, ctx.pix_fmt)
        for plano in trama.planes:
            plano.update(bytes(plano.buffer_size))
        trama.pts = 0
        return bool([*ctx.encode(trama), *ctx.encode(None)])
    except Exception:
        return False


def codificador_de_video(ancho: int, alto: int, fps: int = 60) -> str | None:
    """El primer codificador del equipo que admite esa medida."""
    return next((c for c in CANDIDATOS if _codifica(c, ancho, alto, fps)), None)


def hay_audio() -> bool:
    import av

    try:
        ctx = av.CodecContext.create(AUDIO, "w")
        ctx.sample_rate, ctx.layout, ctx.format = 48000, "stereo", "s16"
        ctx.bit_rate = 192_000
        ctx.time_base = Fraction(1, 48000)
        ctx.open()
    except Exception:
        return False
    return True
