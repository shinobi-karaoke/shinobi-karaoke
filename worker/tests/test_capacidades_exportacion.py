"""Pruebas del comando `capacidades-exportacion` (tarea 0232)."""

import pytest

from shinobi_worker import capacidades_exportacion as ce
from shinobi_worker import h264_sistema, protocolo


@pytest.fixture
def mensajes(monkeypatch):
    emitidos = []
    monkeypatch.setattr(protocolo, "_emitir", emitidos.append)
    return emitidos


def test_con_pyav_real_los_dos_formatos_abren_las_resoluciones_maximas(mensajes):
    ce.capacidades_exportacion({})
    datos = mensajes[-1]["datos"]
    assert datos["version_av"]
    for formato in ("mkv_av1", "webm_vp9"):
        assert datos["formatos"][formato] == {
            "disponible": True,
            "max_16_9": True,
            "max_4_3": True,
            "motivo": None,
        }


def test_sin_libsvtav1_mkv_av1_no_esta_disponible(mensajes, monkeypatch):
    monkeypatch.setattr(ce, "codificador_disponible", lambda nombre: nombre != "libsvtav1")
    ce.capacidades_exportacion({})
    formatos = mensajes[-1]["datos"]["formatos"]
    assert formatos["mkv_av1"]["disponible"] is False
    assert formatos["mkv_av1"]["motivo"] == "codificador"
    assert formatos["webm_vp9"]["disponible"] is True


def test_sin_libopus_ningun_formato_libre_esta_disponible(mensajes, monkeypatch):
    monkeypatch.setattr(ce, "codificador_disponible", lambda nombre: nombre != "libopus")
    ce.capacidades_exportacion({})
    formatos = mensajes[-1]["datos"]["formatos"]
    assert not any(formatos[f]["disponible"] for f in ("mkv_av1", "webm_vp9"))


def test_mp4_depende_de_los_codecs_del_equipo_y_nunca_de_los_de_la_app(mensajes, monkeypatch):
    probados = []
    monkeypatch.setattr(h264_sistema, "_codifica", lambda c, *_: probados.append(c) or False)
    monkeypatch.setattr(h264_sistema, "hay_audio", lambda: True)
    ce.capacidades_exportacion({})
    mp4 = mensajes[-1]["datos"]["formatos"]["mp4_h264"]
    assert mp4["disponible"] is False
    assert mp4["motivo"] == "codificador"
    assert set(probados) == {"h264_nvenc", "h264_amf", "h264_mf"}

    # Un equipo que solo llega a 4:3 lo ofrece ahí; sin AAC del sistema, en ningún sitio.
    monkeypatch.setattr(h264_sistema, "_codifica", lambda c, ancho, *_: ancho < 3000)
    ce.capacidades_exportacion({})
    mp4 = mensajes[-1]["datos"]["formatos"]["mp4_h264"]
    assert (mp4["disponible"], mp4["max_16_9"], mp4["max_4_3"]) == (True, False, True)
    monkeypatch.setattr(h264_sistema, "hay_audio", lambda: False)
    ce.capacidades_exportacion({})
    assert mensajes[-1]["datos"]["formatos"]["mp4_h264"]["disponible"] is False
