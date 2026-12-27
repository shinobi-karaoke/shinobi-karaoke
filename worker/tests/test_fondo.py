"""Imagen o video de fondo: `importar-fondo` (ADR 0036)."""

import json
from fractions import Fraction

import av
import numpy as np
import pytest
from test_cli import ejecutar

from shinobi_worker import fondo
from shinobi_worker.errores import ErrorWorker


def _video(ruta, fps=30, n=45, ancho=320, alto=180, tiempos=None):
    """Cada fotograma lleva su número en 8 barras."""
    with av.open(str(ruta), "w") as c:
        s = c.add_stream("libvpx-vp9", rate=fps, options={"deadline": "realtime", "cpu-used": "8"})
        s.width, s.height, s.pix_fmt = ancho, alto, "yuv420p"
        s.codec_context.time_base = Fraction(1, 1000)
        for i in range(n):
            im = np.zeros((alto, ancho, 3), np.uint8)
            for b in range(8):
                im[:, b * ancho // 8 : (b + 1) * ancho // 8] = 255 if i >> b & 1 else 0
            t = av.VideoFrame.from_ndarray(im, "rgb24")
            t.pts = tiempos[i] if tiempos else round(i * 1000 / fps)
            t.time_base = Fraction(1, 1000)
            c.mux(s.encode(t))
        c.mux(s.encode(None))
    return ruta


def _numeros(ruta):
    with av.open(str(ruta)) as c:
        tramas = list(c.decode(video=0))
    numeros = []
    for t in tramas:
        fila = t.to_ndarray(format="gray")[t.height // 2]
        numeros.append(sum((fila[int((b + 0.5) * t.width / 8)] > 128) << b for b in range(8)))
    return tramas, numeros


@pytest.mark.parametrize(
    ("medida", "maximo", "esperada"),
    [
        ((3840, 2160), (1920, 1080), (1920, 1080)),
        ((1080, 1920), (1920, 1080), (608, 1080)),
        ((641, 361), (1920, 1080), (640, 360)),
    ],
)
def test_medidas(medida, maximo, esperada):
    ancho, alto = fondo.medidas(*medida, maximo)
    assert (ancho, alto) == esperada or (ancho, alto) == (esperada[0] - 2, esperada[1])


def test_video_conserva_cada_fotograma_y_lleva_uno_completo_por_segundo(tmp_path):
    datos = fondo._video(_video(tmp_path / "a.webm"), tmp_path / "s.webm")
    tramas, numeros = _numeros(tmp_path / "s.webm")
    assert numeros == list(range(45))
    assert [i for i, t in enumerate(tramas) if t.key_frame][:2] == [0, 30]
    assert datos == {
        "tipo": "video",
        "ancho": 320,
        "alto": 180,
        "duracion_ms": 1500,
        "fps": 30.0,
    }


def test_video_de_fps_variable_queda_a_ritmo_constante(tmp_path):
    tiempos = [0, 100, 1000, 1100]
    fondo._video(_video(tmp_path / "v.webm", fps=10, n=4, tiempos=tiempos), tmp_path / "s.webm")
    tramas, numeros = _numeros(tmp_path / "s.webm")
    por_tiempo = {round(t.time, 2): v for t, v in zip(tramas, numeros, strict=True)}
    assert por_tiempo[0.0] == 0
    # El segundo fotograma se queda hasta que llega el siguiente.
    assert all(v == 1 for t, v in por_tiempo.items() if 0.2 <= t <= 0.8)
    assert numeros[-1] == 3


def test_60_fps_baja_a_30(tmp_path):
    datos = fondo._video(_video(tmp_path / "a.webm", fps=60, n=60), tmp_path / "s.webm")
    assert datos["fps"] == 30.0
    assert datos["duracion_ms"] == 1000
    assert _numeros(tmp_path / "s.webm")[1] == list(range(0, 60, 2))


def _jpeg(ruta, orientacion=None):
    im = np.zeros((120, 200, 3), np.uint8)
    im[:, :100] = 255  # mitad izquierda blanca
    t = av.VideoFrame.from_ndarray(im, "rgb24").reformat(format="yuvj420p")
    t.pts, t.time_base = 0, Fraction(1, 1)
    c = av.CodecContext.create("mjpeg", "w")
    c.width, c.height, c.pix_fmt, c.time_base = 200, 120, "yuvj420p", Fraction(1, 1)
    datos = b"".join(bytes(p) for p in [*c.encode(t), *c.encode(None)])
    if orientacion:
        tiff = b"MM\x00*\x00\x00\x00\x08\x00\x01\x01\x12\x00\x03\x00\x00\x00\x01\x00"
        tiff += bytes([orientacion]) + b"\x00\x00\x00\x00\x00\x00"
        cuerpo = b"Exif\x00\x00" + tiff
        datos = datos[:2] + b"\xff\xe1" + (len(cuerpo) + 2).to_bytes(2, "big") + cuerpo + datos[2:]
    ruta.write_bytes(datos)
    return ruta


def test_foto_de_telefono_se_endereza(tmp_path):
    datos = fondo._imagen(_jpeg(tmp_path / "f.jpg", orientacion=6), tmp_path / "s.jpg")
    assert (datos["ancho"], datos["alto"]) == (120, 200)
    with av.open(str(tmp_path / "s.jpg")) as c:
        gris = next(c.decode(video=0)).to_ndarray(format="gray")
    # Orientación 6: girar 90° a la derecha; lo que estaba a la izquierda queda arriba.
    assert gris[20].mean() > 200 and gris[180].mean() < 50


def _comando(entrada, salida):
    return ejecutar(
        "importar-fondo", "--args", json.dumps({"entrada": str(entrada), "salida": str(salida)})
    )


def test_comando_y_archivo_no_valido(tmp_path):
    _, lineas = _comando(_jpeg(tmp_path / "f.jpg"), tmp_path / "s")
    assert lineas[-1]["tipo"] == "resultado"
    assert (tmp_path / "s.jpg").is_file()
    falso = tmp_path / "x.mp4"
    falso.write_bytes(b"no es un video")
    _, lineas = _comando(falso, tmp_path / "t")
    assert lineas[-1]["codigo"] == "FORMATO_NO_SOPORTADO"
    assert not (tmp_path / "t.webm").exists()


def test_extension_no_admitida(tmp_path, monkeypatch):
    (tmp_path / "a.txt").write_text("hola")
    with pytest.raises(ErrorWorker):
        fondo.importar_fondo({"entrada": str(tmp_path / "a.txt"), "salida": str(tmp_path / "s")})


def test_video_de_cancion_dura_lo_mismo_que_el_audio(tmp_path):
    (tmp_path / "fuente").mkdir()
    origen = _video(tmp_path / "a.webm")
    for ms, esperados in [(2000, [*range(45), *[44] * 15]), (1000, list(range(30)))]:
        datos = fondo.video_de_cancion(origen, tmp_path, ms)
        assert _numeros(tmp_path / "fuente" / "video.webm")[1] == esperados
        assert datos["duracion_ms"] == ms and len(datos["id"]) == 64


def test_video_de_cancion_de_mas_de_20_minutos(tmp_path):
    with pytest.raises(ErrorWorker) as e:
        fondo.video_de_cancion(tmp_path / "a.webm", tmp_path, 1_200_001)
    assert e.value.codigo == "FORMATO_NO_SOPORTADO"
