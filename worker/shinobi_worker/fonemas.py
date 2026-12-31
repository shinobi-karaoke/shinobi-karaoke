"""Pronunciación de cada palabra con eSpeak NG (ADR 0047 §7), llamando a su biblioteca."""

from __future__ import annotations

import ctypes
import re
from collections.abc import Callable, Mapping

from .errores import ErrorWorker

VOCES = {"es": "es-419", "en": "en-us", "pt": "pt-br"}

_SOLO_RECUPERAR = 2  # AUDIO_OUTPUT_SYNCHRONOUS: no abre ningún dispositivo de sonido
_NO_SALIR = 0x8000  # espeakINITIALIZE_DONT_EXIT
_UTF8 = 1
_IPA_CON_GUION_BAJO = 0x02 | (ord("_") << 8)
_CAMBIO_DE_IDIOMA = re.compile(r"\([a-z-]+\)")

Pronunciador = Callable[[str, str], list[str]]


def crear_pronunciador() -> Pronunciador:
    """Devuelve `(palabra, idioma) -> fonemas IPA`. Se inicializa una vez por proceso."""
    try:
        import espeakng_loader
    except ImportError as e:
        raise ErrorWorker("RUNTIME_NO_DISPONIBLE", "Falta eSpeak NG") from e
    lib = ctypes.CDLL(espeakng_loader.get_library_path())
    datos = espeakng_loader.get_data_path().encode("utf-8")
    if lib.espeak_Initialize(_SOLO_RECUPERAR, 0, datos, _NO_SALIR) <= 0:
        raise ErrorWorker("RUNTIME_NO_DISPONIBLE", "No se pudo iniciar eSpeak NG")
    lib.espeak_TextToPhonemes.restype = ctypes.c_char_p
    lib.espeak_TextToPhonemes.argtypes = [
        ctypes.POINTER(ctypes.c_char_p),
        ctypes.c_int,
        ctypes.c_int,
    ]
    vigente: str | None = None

    def pronunciar(palabra: str, idioma: str) -> list[str]:
        nonlocal vigente
        if idioma != vigente:
            if lib.espeak_SetVoiceByName(VOCES[idioma].encode()) != 0:
                raise ErrorWorker("RUNTIME_NO_DISPONIBLE", f"eSpeak NG no tiene la voz {idioma}")
            vigente = idioma
        resto = ctypes.c_char_p(palabra.encode("utf-8"))
        partes: list[str] = []
        while resto.value:
            crudo = lib.espeak_TextToPhonemes(ctypes.byref(resto), _UTF8, _IPA_CON_GUION_BAJO)
            partes.append((crudo or b"").decode("utf-8"))
        texto = _CAMBIO_DE_IDIOMA.sub("", "_".join(partes))
        texto = re.sub("[ˈˌ-]", "", texto)
        return [f for f in re.split(r"[_\s]+", texto) if f]

    return pronunciar


def limpiar(palabra: str) -> str:
    """Sin signos: solo letras, cifras y apóstrofos."""
    return re.sub(r"[^\w']", "", palabra.lower().replace("’", "'")).replace("_", "")


def a_ids(fonemas: list[str], vocabulario: Mapping[str, int]) -> list[int]:
    """Fonemas a índices del modelo; uno compuesto que no exista se parte en sus signos."""
    ids: list[int] = []
    for f in fonemas:
        if f in vocabulario:
            ids.append(vocabulario[f])
        else:
            ids += [vocabulario[c] for c in f if c in vocabulario]
    return ids
