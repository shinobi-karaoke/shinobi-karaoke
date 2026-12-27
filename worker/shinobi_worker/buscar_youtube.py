"""Comando `buscar-youtube` (propuesta 050): primeros resultados, sin descargar nada.

Los dobles de prueba se activan con `SHINOBI_YTDLP_FALSO` (`busqueda.json`).
"""

from __future__ import annotations

import base64
import re
import urllib.request
from collections.abc import Mapping
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from . import miniatura, protocolo
from .errores import ArgumentosNoValidos
from .listas_youtube import _entrada
from .youtube import FuenteYoutube, fuente_desde_entorno

MAX_RESULTADOS = 12
MAX_TEXTO = 200
_ANCHO_MINIATURA = 160
_PLAZO_S = 4
_HOST_MINIATURAS = re.compile(r"^https://i\d?\.ytimg\.com/")


def _miniatura(e: Mapping[str, Any]) -> str | None:
    """JPEG en base64; sin ella el resultado se muestra igual."""
    try:
        url = miniatura.elegir_url(e)
        if not url or not _HOST_MINIATURAS.match(url):
            return None
        with urllib.request.urlopen(url, timeout=_PLAZO_S) as r:
            crudo = r.read(miniatura.MAX_BYTES_ORIGEN)
        return base64.b64encode(miniatura.a_jpeg(crudo, _ANCHO_MINIATURA)).decode("ascii")
    except Exception as error:
        protocolo.log("warning", f"Sin miniatura: {type(error).__name__}")
        return None


def buscar_youtube(args: dict[str, Any], fuente: FuenteYoutube | None = None) -> None:
    texto = args.get("texto")
    if not isinstance(texto, str) or not texto.strip() or len(texto) > MAX_TEXTO:
        raise ArgumentosNoValidos("'texto' debe tener entre 1 y 200 caracteres")
    fuente = fuente or fuente_desde_entorno()
    protocolo.progreso("consultando", None)
    crudas = [
        e
        for e in fuente.buscar(texto.strip(), MAX_RESULTADOS).get("entries") or []
        if isinstance(e, Mapping)
    ]
    # Los directos, los canales y las listas no se pueden añadir: no se muestran.
    validas = [(e, r) for e in crudas if (r := _entrada(e)) and r["disponible"] and r["duracion_s"]]
    with ThreadPoolExecutor(MAX_RESULTADOS) as hilos:
        imagenes = list(hilos.map(lambda par: _miniatura(par[0]), validas))
    protocolo.resultado(
        {
            "resultados": [
                {
                    "id": r["id"],
                    "titulo": r["titulo"],
                    "canal": r["canal"],
                    "duracion_s": r["duracion_s"],
                    "miniatura_jpeg_base64": imagen,
                }
                for (_, r), imagen in zip(validas, imagenes, strict=True)
            ]
        }
    )
