"""Comando `resolver-youtube` (ADR 0042): direcciones directas de un video, sin descargarlo."""

from __future__ import annotations

import re
import time
from collections.abc import Mapping
from typing import Any
from urllib.parse import parse_qs, urlsplit

from . import protocolo
from .errores import ErrorWorker
from .youtube import FuenteYoutube, fuente_desde_entorno, url_canonica, validar_url

ALTO_MAXIMO = 1080
#: Lo que Chromium reproduce por esquema propio: H.264, VP9 y AV1 con AAC u Opus.
_VIDEO = re.compile(r"^(avc1|vp0?9|av01)", re.IGNORECASE)
_AUDIO = re.compile(r"^(mp4a|opus)", re.IGNORECASE)
_VIDA_POR_DEFECTO_S = 3600


def _pista(f: Mapping[str, Any], tipo: str) -> dict[str, Any]:
    caduca = parse_qs(urlsplit(f["url"]).query).get("expire", [""])[0]
    contenedor = "webm" if f.get("ext") == "webm" else "mp4"
    return {
        "url": f["url"],
        "mime": f"{tipo}/{contenedor}",
        "agente": (f.get("http_headers") or {}).get("User-Agent"),
        "caduca_s": int(caduca) if caduca.isdigit() else int(time.time()) + _VIDA_POR_DEFECTO_S,
    }


def elegir(info: Mapping[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """La mejor imagen hasta 1080p y el mejor sonido, en archivos sueltos (sin listas HLS)."""
    sueltos = [
        f
        for f in info.get("formats") or []
        if isinstance(f, Mapping) and f.get("url") and f.get("protocol") in ("https", "http")
    ]
    videos = [
        f
        for f in sueltos
        if _VIDEO.match(f.get("vcodec") or "")
        and f.get("acodec") in (None, "none")
        and 0 < (f.get("height") or 0) <= ALTO_MAXIMO
    ]
    audios = [
        f
        for f in sueltos
        if _AUDIO.match(f.get("acodec") or "")
        and f.get("vcodec") in (None, "none")
        # Las variantes «drc» comprimen el volumen.
        and "drc" not in str(f.get("format_id"))
    ]
    if not videos or not audios:
        raise ErrorWorker("VIDEO_NO_DISPONIBLE", "El vídeo no se puede reproducir sin descargarlo")
    # A igual alto, H.264: es el que casi todos los equipos decodifican por hardware.
    video = max(
        videos,
        key=lambda f: (f["height"], str(f["vcodec"]).startswith("avc1"), f.get("tbr") or 0),
    )
    audio = max(audios, key=lambda f: (f.get("language_preference") or 0, f.get("abr") or 0))
    return _pista(video, "video"), _pista(audio, "audio")


def resolver_youtube(args: dict[str, Any], fuente: FuenteYoutube | None = None) -> None:
    id_video = validar_url(args.get("url"))
    fuente = fuente or fuente_desde_entorno()
    protocolo.progreso("consultando", None)
    video, audio = elegir(fuente.info_completa(url_canonica(id_video)))
    protocolo.resultado({"video": video, "audio": audio})
