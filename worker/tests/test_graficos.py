"""Codificación con la tarjeta gráfica (ADR 0050).

Casi todas simulan la tarjeta con los codificadores por software y corren en cualquier equipo.
Las marcadas `grafica` usan la de verdad: `uv run pytest -m grafica`.
"""

import io
import time

import av
import numpy as np
import pytest
from test_exportar import _args

from shinobi_worker import exportar as ex
from shinobi_worker import graficos, protocolo
from shinobi_worker.errores import ArgumentosNoValidos, ErrorWorker

FPS, SEGUNDOS = 24, 2
TOTAL = FPS * SEGUNDOS


@pytest.fixture
def mensajes(monkeypatch):
    emitidos = []
    monkeypatch.setattr(protocolo, "_emitir", emitidos.append)
    return emitidos


@pytest.fixture
def simulada(monkeypatch):
    """Una «tarjeta» que en realidad es SVT-AV1."""
    monkeypatch.setattr(graficos, "CANDIDATOS", {"mkv_av1": ("libsvtav1",), "webm_vp9": ()})
    monkeypatch.setattr(graficos, "pix_fmt", lambda _: "yuv420p")
    monkeypatch.setattr(graficos, "opciones", lambda _, crf: {"preset": "10", "crf": str(crf)})
    monkeypatch.setattr(graficos, "MEDIDAS", ((640, 360),))


def _numerados(ancho=640, alto=480) -> bytes:
    """Cada fotograma lleva su número escrito en 6 bloques blancos o negros."""
    cuadros = np.full((TOTAL, alto, ancho, 4), 60, dtype=np.uint8)
    for n in range(TOTAL):
        for bit in range(6):
            cuadros[n, 100:180, 20 + bit * 100 : 100 + bit * 100] = 255 if n >> bit & 1 else 0
    return cuadros.tobytes()


def _numeros(ruta) -> list[tuple[int, int]]:
    """(número que se ve, instante en fotogramas) de cada fotograma."""
    with av.open(ruta) as f:
        return [
            (
                sum((t.to_ndarray(format="gray")[140, 60 + b * 100] > 128) << b for b in range(6)),
                round(float(t.pts * t.time_base) * FPS),
            )
            for t in f.decode(video=0)
        ]


def _clic(ruta) -> float:
    with av.open(ruta) as f:
        tramas = list(f.decode(audio=0))
    onda = np.abs(np.concatenate([t.to_ndarray().reshape(-1, 2).max(1) for t in tramas]))
    return float(tramas[0].pts * tramas[0].time_base) + int(onda.argmax()) / 48000


def _exportar_con_clic(tmp_path, monkeypatch, codificador):
    clic = np.zeros((2, 48000 * SEGUNDOS), dtype=np.float32)
    clic[:, 48000:48048] = 0.9
    monkeypatch.setattr(ex, "_preparar_audio", lambda *_: clic)
    tmp_path.mkdir(exist_ok=True)
    args = {**_args(tmp_path, "mkv_av1"), "ancho": 640, "alto": 480}
    if codificador:
        args["codificador"] = codificador
    ex.exportar(args, io.BytesIO(_numerados()))
    return args["temporal"]


# --- Detección --------------------------------------------------------------------------


def test_un_codificador_que_acierta_funciona(mensajes, simulada):
    assert graficos.funciona("libsvtav1")


def test_que_exista_no_basta_si_pierde_fotogramas(mensajes, simulada, monkeypatch):
    real = av.CodecContext.create

    class Recortado:
        """Lector que se queda sin el último fotograma, como un controlador que no vacía."""

        def __init__(self, ctx):
            self.ctx = ctx

        def decode(self, paquete):
            tramas = self.ctx.decode(paquete)
            return tramas[:-1] if paquete is None else tramas

    monkeypatch.setattr(
        av.CodecContext,
        "create",
        lambda nombre, modo: Recortado(real(nombre, modo)) if modo == "r" else real(nombre, modo),
    )
    assert not graficos.funciona("libsvtav1")
    assert "fotogramas" in mensajes[-1]["mensaje"]


def test_mala_calidad_no_vale(mensajes, simulada, monkeypatch):
    monkeypatch.setattr(graficos, "PSNR_MINIMO", 90.0)
    assert not graficos.funciona("libsvtav1")
    assert "dB" in mensajes[-1]["mensaje"]


def test_un_codificador_que_no_abre_no_funciona(mensajes):
    assert not graficos.funciona("no_existe")


def test_nunca_h264_ni_hevc():
    todos = [c for lista in graficos.CANDIDATOS.values() for c in lista]
    assert todos and all(c.startswith(("av1_", "vp9_")) for c in todos)


def test_el_resultado_guardado_vale_hasta_que_cambia_la_clave(mensajes, monkeypatch):
    pruebas = []
    monkeypatch.setattr(graficos, "funciona", lambda c: pruebas.append(c) or c == "av1_amf")
    monkeypatch.setattr(graficos, "clave_del_equipo", lambda: "controlador 1")
    graficos.codificadores_graficos({})
    primero = mensajes[-1]["datos"]
    assert primero == {
        "clave": "controlador 1",
        "codificadores": {"mkv_av1": "av1_amf", "webm_vp9": None},
        "probado": True,
    }
    assert pruebas == ["av1_nvenc", "av1_amf", "vp9_qsv"]

    graficos.codificadores_graficos({"anterior": primero})
    assert mensajes[-1]["datos"] == {**primero, "probado": False}
    assert len(pruebas) == 3

    monkeypatch.setattr(graficos, "clave_del_equipo", lambda: "controlador 2")
    graficos.codificadores_graficos({"anterior": primero})
    assert mensajes[-1]["datos"]["probado"] is True
    assert len(pruebas) == 6


@pytest.mark.parametrize(
    "anterior",
    [None, "texto", {"clave": "k"}, {"clave": "k", "codificadores": {"mkv_av1": "h264_nvenc"}}],
)
def test_un_resultado_guardado_raro_no_se_usa(mensajes, monkeypatch, anterior):
    monkeypatch.setattr(graficos, "funciona", lambda _: False)
    monkeypatch.setattr(graficos, "clave_del_equipo", lambda: "k")
    graficos.codificadores_graficos({"anterior": anterior})
    assert mensajes[-1]["datos"]["probado"] is True


def test_sin_clave_se_prueba_siempre(mensajes, monkeypatch):
    monkeypatch.setattr(graficos, "funciona", lambda _: False)
    monkeypatch.setattr(graficos, "clave_del_equipo", lambda: None)
    anterior = {"clave": None, "codificadores": {"mkv_av1": None, "webm_vp9": None}}
    graficos.codificadores_graficos({"anterior": anterior})
    assert mensajes[-1]["datos"]["probado"] is True


# --- Exportación ------------------------------------------------------------------------


def test_solo_admite_los_codificadores_del_formato(tmp_path):
    for formato, codec in (
        ("mkv_av1", "h264_nvenc"),
        ("mkv_av1", "vp9_qsv"),
        ("webm_vp9", "av1_nvenc"),
        ("mp4_h264", "h264_nvenc"),
    ):
        with pytest.raises(ArgumentosNoValidos):
            ex._validar({**_args(tmp_path, formato), "codificador": codec})


@pytest.mark.parametrize("falla_en", [0, 30, None])
def test_un_fallo_de_la_tarjeta_tiene_su_codigo_y_no_deja_nada(
    tmp_path, mensajes, simulada, monkeypatch, falla_en
):
    """Al abrir, a mitad y al vaciar (`None`)."""
    abrir = av.open

    class Flujo:
        def __init__(self, flujo):
            object.__setattr__(self, "f", flujo)

        def __getattr__(self, k):
            return getattr(self.f, k)

        def __setattr__(self, k, v):
            setattr(self.f, k, v)

        def encode(self, trama):
            if (trama.pts if trama is not None else None) == falla_en:
                raise av.error.ExternalError(1, "la tarjeta dejó de responder")
            return self.f.encode(trama)

    class Contenedor:
        def __init__(self, c):
            self.c = c

        def __getattr__(self, k):
            return getattr(self.c, k)

        def add_stream(self, codec, **o):
            flujo = self.c.add_stream(codec, **o)
            return Flujo(flujo) if codec == "libsvtav1" else flujo

    monkeypatch.setattr(
        av,
        "open",
        lambda *a, **k: Contenedor(abrir(*a, **k)) if k.get("mode") == "w" else abrir(*a, **k),
    )
    args = {**_args(tmp_path, "mkv_av1"), "ancho": 640, "alto": 480, "codificador": "libsvtav1"}
    with pytest.raises(ErrorWorker) as e:
        ex.exportar(args, io.BytesIO(_numerados()))
    assert e.value.codigo == "CODIFICADOR_GRAFICO"
    assert e.value.detalle == {"fotograma": TOTAL if falla_en is None else falla_en}
    assert not (tmp_path / "salida.tmp").exists()


def test_sin_disco_no_se_culpa_a_la_tarjeta():
    error = ex._traducir(OSError(28, "sin espacio"), 3)
    assert error.codigo == "SIN_ESPACIO"


# --- Con la tarjeta de verdad ---------------------------------------------------------------


@pytest.fixture
def tarjeta(mensajes):
    codec = next((c for c in graficos.CANDIDATOS["mkv_av1"] if graficos.funciona(c)), None)
    if codec is None:
        pytest.skip("este equipo no tiene un codificador AV1 en la tarjeta gráfica")
    return codec


@pytest.mark.grafica
def test_real_mismo_fotograma_y_mismo_sonido_que_sin_tarjeta(tmp_path, tarjeta, monkeypatch):
    con = _exportar_con_clic(tmp_path / "con", monkeypatch, tarjeta)
    sin = _exportar_con_clic(tmp_path / "sin", monkeypatch, None)
    esperado = [(n, n) for n in range(TOTAL)]
    assert _numeros(con) == esperado
    assert _numeros(sin) == esperado
    assert abs(_clic(con) - 1) < 0.01
    assert abs(_clic(con) - _clic(sin)) < 0.001
    with av.open(con) as f:
        assert "matroska" in f.format.name
        sv, sa = f.streams.video[0], f.streams.audio[0]
        assert (sv.codec_context.codec.canonical_name, sa.codec_context.name) == ("av1", "opus")
        assert (sv.codec_context.color_range, sv.codec_context.colorspace) == (1, 1)


def _letra(n: int, ancho: int, alto: int):
    """Bloques de «letra» nítida con un barrido que avanza, sobre un degradado: BGRA."""
    y, x = np.ogrid[:alto, :ancho]
    gris = np.broadcast_to(20 + y * 40 // alto, (alto, ancho)).astype(np.uint8).copy()
    trazo = (x % 48 < 10) | (y % 90 < 9)
    for linea in range(3):
        arriba = alto // 5 * (linea + 1)
        zona = np.zeros((alto, ancho), dtype=bool)
        zona[arriba : arriba + alto // 12, ancho // 8 : ancho * 7 // 8] = True
        gris[zona & trazo] = 255
        gris[zona & trazo & (x < ancho // 8 + n * ancho // 80) & (linea == 1)] = 150
    cuadro = np.full((alto, ancho, 4), 255, dtype=np.uint8)
    cuadro[..., :3] = gris[..., None]
    return cuadro


@pytest.mark.grafica
@pytest.mark.parametrize(
    ("ancho", "alto", "crf", "preset"), [(1920, 1080, 32, 8), (3840, 2160, 35, 10)]
)
def test_real_calidad_equiparable_a_tamano_similar(
    tmp_path, tarjeta, mensajes, ancho, alto, crf, preset
):
    total = FPS * SEGUNDOS
    originales = [_letra(n, ancho, alto) for n in range(total)]
    datos = b"".join(c.tobytes() for c in originales)
    medidas = {}
    for nombre, extra in (("sin", {}), ("con", {"codificador": tarjeta})):
        carpeta = tmp_path / nombre
        carpeta.mkdir()
        args = {
            **_args(carpeta, "mkv_av1"),
            "ancho": ancho,
            "alto": alto,
            "parametros": {"preset": preset, "crf": crf},
            "hilos": 0,
            **extra,
        }
        inicio = time.perf_counter()
        ex.exportar(args, io.BytesIO(datos))
        tiempo = time.perf_counter() - inicio
        error = 0.0
        with av.open(args["temporal"]) as f:
            bytes_video = sum(p.size for p in f.demux(video=0))
        with av.open(args["temporal"]) as f:
            for cuadro, trama in zip(originales, f.decode(video=0), strict=True):
                visto = trama.to_ndarray(format="bgr24")[..., 1].astype(np.int32)
                error += float(np.mean((visto - cuadro[..., 1]) ** 2))
        medidas[nombre] = (10 * np.log10(255**2 / (error / total)), bytes_video, tiempo)
    print(f"\n{tarjeta} {ancho}x{alto}: PSNR, bytes de video y segundos {medidas}")
    assert medidas["con"][0] >= medidas["sin"][0] - 1.5
    assert medidas["con"][1] <= medidas["sin"][1] * 1.5
