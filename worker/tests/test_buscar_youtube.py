"""`buscar-youtube` con el doble `FuenteYoutubeFalsa` (sin red)."""

import json

import pytest

from shinobi_worker.buscar_youtube import buscar_youtube
from shinobi_worker.errores import ArgumentosNoValidos, ErrorWorker
from shinobi_worker.youtube import FuenteYoutubeFalsa


def test_solo_los_videos_que_se_pueden_anadir(tmp_path, capsys):
    entradas = [
        {"id": "aaaaaaaaaaa", "title": "Tema (Karaoke)", "channel": "Canal", "duration": 200},
        {"id": "bbbbbbbbbbb", "title": "En directo", "live_status": "is_live"},
        {"id": "UCcanal", "title": "Un canal"},
        {"id": "ccccccccccc", "title": "[Private video]", "duration": 10},
    ]
    (tmp_path / "busqueda.json").write_text(json.dumps({"entries": entradas}), encoding="utf-8")
    buscar_youtube({"texto": " tema "}, FuenteYoutubeFalsa(tmp_path))
    datos = json.loads(capsys.readouterr().out.splitlines()[-1])["datos"]
    assert datos["resultados"] == [
        {
            "id": "aaaaaaaaaaa",
            "titulo": "Tema (Karaoke)",
            "canal": "Canal",
            "duracion_s": 200.0,
            "miniatura_jpeg_base64": None,
        }
    ]


def test_errores(tmp_path):
    for texto in ("  ", "x" * 201, None):
        with pytest.raises(ArgumentosNoValidos):
            buscar_youtube({"texto": texto}, FuenteYoutubeFalsa(tmp_path))
    (tmp_path / "busqueda.json").write_text('{"error": "Sign in to confirm you\'re not a bot"}')
    with pytest.raises(ErrorWorker) as e:
        buscar_youtube({"texto": "x"}, FuenteYoutubeFalsa(tmp_path))
    assert e.value.codigo == "YOUTUBE_BLOQUEADO"
