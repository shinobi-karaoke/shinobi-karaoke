"""`resolver-youtube` con el doble `FuenteYoutubeFalsa` (sin red)."""

import json

import pytest

from shinobi_worker.errores import ErrorWorker
from shinobi_worker.resolver_youtube import elegir, resolver_youtube
from shinobi_worker.youtube import FuenteYoutubeFalsa

ID = "aaaaaaaaaaa"


def formato(id_f, **extra):
    base = {"format_id": id_f, "url": f"https://x.googlevideo.com/{id_f}?expire=99", "ext": "mp4"}
    return {**base, "protocol": "https", "vcodec": "none", "acodec": "none", **extra}


FORMATOS = [
    formato("720", vcodec="avc1.4D", height=720, tbr=900),
    formato("1080v", vcodec="vp9", height=1080, tbr=9000, ext="webm"),
    formato("1080h", vcodec="avc1.64", height=1080, tbr=100),
    formato("4k", vcodec="av01.0", height=2160, tbr=1),
    formato("hls", vcodec="avc1.64", height=1080, tbr=9999, protocol="m3u8_native"),
    formato("251", acodec="opus", abr=130, ext="webm"),
    formato("251-drc", acodec="opus", abr=140, ext="webm"),
    formato("140", acodec="mp4a.40.2", abr=128),
]


def test_elige_1080_h264_y_el_mejor_sonido(tmp_path, capsys):
    (tmp_path / f"{ID}.json").write_text(json.dumps({"formats": FORMATOS}), encoding="utf-8")
    url = f"https://www.youtube.com/watch?v={ID}"
    resolver_youtube({"url": url}, FuenteYoutubeFalsa(tmp_path))
    datos = json.loads(capsys.readouterr().out.splitlines()[-1])["datos"]
    assert datos["video"] == {
        "url": "https://x.googlevideo.com/1080h?expire=99",
        "mime": "video/mp4",
        "agente": None,
        "caduca_s": 99,
    }
    assert "/251?" in datos["audio"]["url"]
    assert datos["audio"]["mime"] == "audio/webm"


def test_sin_pistas_sueltas_no_se_puede():
    with pytest.raises(ErrorWorker) as e:
        elegir({"formats": FORMATOS[:5]})
    assert e.value.codigo == "VIDEO_NO_DISPONIBLE"
