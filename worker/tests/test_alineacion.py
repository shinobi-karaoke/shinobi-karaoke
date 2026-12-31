"""Alineación sin modelo ni eSpeak: camino CTC, finales y montaje (ADR 0047)."""

import numpy as np
import pytest

from shinobi_worker.alineacion import (
    Palabra,
    alinear_letra,
    alinear_ventanas,
    corregir_primera,
    fin_de_linea,
    montar,
    silencios,
    viterbi,
    voz_sin_letra,
)
from shinobi_worker.errores import ArgumentosNoValidos, ErrorWorker
from shinobi_worker.fonemas import a_ids, limpiar


def _logp(simbolos: list[int], n: int = 6, otros: float = 0.02) -> np.ndarray:
    p = np.full((len(simbolos), n), otros)
    p[np.arange(len(simbolos)), simbolos] = 1 - otros * (n - 1)
    return np.log(p).astype(np.float32)


def test_viterbi_encuentra_cada_simbolo():
    r = viterbi(_logp([0, 1, 1, 0, 2, 3, 3, 0]), [1, 2, 3])
    assert [x[:2] for x in r] == [(1, 3), (4, 5), (5, 7)]
    assert all(x[2] == pytest.approx(0.9) for x in r)


def test_viterbi_separa_dos_simbolos_iguales():
    r = viterbi(_logp([1, 1, 0, 1, 0]), [1, 1])
    assert [x[:2] for x in r] == [(0, 2), (3, 4)]


def test_viterbi_con_mas_de_128_estados():
    objetivo = [1, 2, 3] * 60
    r = viterbi(_logp(objetivo), objetivo)
    assert [x[0] for x in r] == list(range(180))


def test_la_voz_que_no_esta_en_la_letra_no_arrastra_las_lineas():
    # Se canta 4 5 | 1 2 | 4 5 | 3 y la letra solo trae 1 2 y 3.
    logp = _logp([4, 5, 4, 5, 0, 1, 2, 0, 4, 5, 4, 5, 0, 3, 0, 4, 5, 4])
    r = viterbi(logp, [1, 2, 3], inicios=[0, 2])
    assert [x[0] for x in r] == [5, 6, 13]


def test_un_estribillo_repetido_se_queda_en_su_primera_vez():
    canto = [1, 2, 0, 3, 4, 0]
    r = viterbi(_logp(canto * 2), [1, 2, 3, 4], inicios=[0, 2])
    assert [x[0] for x in r] == [0, 1, 3, 4]


def test_un_inicio_a_mano_manda_y_si_no_cabe_se_ignora():
    canto = [1, 2, 0, 0, 1, 2, 0, 3]
    libre = viterbi(_logp(canto), [1, 2, 3], inicios=[0, 2])
    assert libre[0][0] == 0
    fija = viterbi(_logp(canto), [1, 2, 3], inicios=[0, 2], anclas={0: (3, 5)})
    assert [x[0] for x in fija] == [4, 5, 7]
    imposible = viterbi(_logp(canto), [1, 2, 3], inicios=[0, 2], anclas={0: (7, 7)})
    assert [x[:2] for x in imposible] == [x[:2] for x in libre]


def test_letra_mas_larga_que_el_audio():
    with pytest.raises(ErrorWorker) as e:
        viterbi(_logp([1, 2]), [1, 2, 3])
    assert e.value.codigo == "AUDIO_DEMASIADO_CORTO"


def _db(*tramos: tuple[int, float]) -> np.ndarray:
    return np.concatenate([np.full(ms // 10, db) for ms, db in tramos])


@pytest.mark.parametrize(
    ("db", "palabra", "tope", "fin"),
    [
        # La voz sigue sonando 500 ms tras la última palabra.
        (_db((1500, -10), (1000, -60)), (500, 1000), 2500, 1500),
        # Se corta en el inicio de lo siguiente.
        (_db((1500, -10), (1000, -60)), (500, 1000), 1200, 1200),
        # La palabra se estiró sobre un silencio largo: cierra donde calló.
        (_db((800, -10), (3000, -60)), (500, 3500), 3800, 800),
        # Nunca se alarga más de 3 s.
        (
            _db(
                (9000, -10),
            ),
            (500, 1000),
            9000,
            4000,
        ),
    ],
)
def test_fin_de_linea(db, palabra, tope, fin):
    assert fin_de_linea(db, Palabra(*palabra, 1.0), tope) == fin


@pytest.mark.parametrize(
    ("sonido", "primera", "silabas", "esperada"),
    [
        # Cola del verso anterior, 7 s de solo callado y la palabra: empieza donde vuelve la voz.
        (((500, -10), (7000, -60), (2000, -10)), (100, 7800), False, (7500, 7800)),
        # Ruido suelto en el solo: vale la última vez que vuelve la voz.
        (
            ((500, -10), (3000, -60), (200, -20), (3000, -60), (2000, -10)),
            (100, 7000),
            False,
            (6700, 7000),
        ),
        # Una nota larga de verdad, sin silencio, no se toca.
        (((5000, -10),), (100, 4000), False, (100, 4000)),
        # Una palabra normal con una pausa dentro tampoco.
        (((400, -10), (500, -60), (2000, -10)), (100, 1200), False, (100, 1200)),
        # «Oh-oh» calla entre sílabas; un solo entero, no.
        (((500, -10), (800, -60), (2000, -10)), (100, 1900), True, (100, 1900)),
        (((500, -10), (4000, -60), (2000, -10)), (100, 5000), True, (4500, 5000)),
        # Un instante sobre la cola del verso anterior, lejos de la palabra siguiente.
        (((1500, -10), (1500, -60), (2000, -10)), (1000, 1020), False, (3000, 3400)),
        # El mismo instante, pero con su propia voz: es un «oh» cantado.
        (((900, -60), (300, -10), (1800, -60), (2000, -10)), (1000, 1020), False, (1000, 1020)),
    ],
)
def test_la_primera_palabra_no_se_come_el_silencio(sonido, primera, silabas, esperada):
    siguiente = Palabra(max(primera[1], 3400), max(primera[1], 3400) + 200, 0.8)
    palabras = [None, Palabra(*primera, 0.7), siguiente]
    corregir_primera(_db(*sonido) > -25, palabras, silabas)
    assert (palabras[1].inicio_ms, palabras[1].fin_ms) == esperada
    assert palabras[2] == siguiente


def test_montar_corrige_el_inicio_y_respeta_el_puesto_a_mano():
    # Dos símbolos de la misma palabra, uno a cada lado de 3 s de silencio.
    logp = _logp([1, *[0] * 159, 2, 0])
    db = _db((100, -10), (3000, -60), (140, -10))
    r = montar(logp, db, [[[1, 2]]], 20)
    assert (r[0]["inicio_ms"], r[0]["palabras"][0]["inicio_ms"]) == (3100, 3100)
    r = montar(logp, db, [[[1, 2]]], 20, [0])
    assert r[0]["inicio_ms"] == 0


def test_montar_conserva_lineas_y_palabras_sin_sonido():
    logp = _logp([0, 1, 0, 2, 0, 0, 3, 0])
    db = _db((160, -10))
    r = montar(logp, db, [[[1], [], [2]], [[]], [[3]]], 20)
    assert [x["inicio_ms"] for x in r] == [20, None, 120]
    assert r[0]["palabras"][1] is None
    assert r[0]["fin_ms"] <= 120
    assert r[1] == {"inicio_ms": None, "fin_ms": None, "confianza": None, "palabras": [None]}


def test_limpiar_y_fonemas_compuestos():
    assert limpiar("¡Corazón!…") == "corazón"
    assert limpiar("don’t") == "don't"
    assert limpiar("—") == ""
    assert a_ids(["a", "tʃ", "xy"], {"a": 1, "tʃ": 2, "x": 3}) == [1, 2, 3]


def test_argumentos():
    with pytest.raises(ArgumentosNoValidos):
        alinear_letra({"entrada": "/v", "modelo_dir": "/m", "dispositivo": "cpu", "lineas": []})
    with pytest.raises(ArgumentosNoValidos):
        alinear_letra(
            {
                "entrada": "/v",
                "modelo_dir": "/m",
                "dispositivo": "cpu",
                "lineas": [{"id": "a", "idioma": "fr", "palabras": ["x"]}],
            }
        )


def test_un_coro_que_no_suena_se_salta_y_no_mueve_la_voz_principal():
    logp = _logp([1, 1, 2, 2, 0, 3, 3, 4, 0], otros=0.001)
    con = viterbi(logp, [1, 2, 5, 5, 3, 4], opcionales=[(2, 4)])
    assert con[2] is None and con[3] is None
    assert [x[0] for x in con if x] == [0, 2, 5, 7]
    # Si suena, se queda, aunque se pueda saltar.
    suena = viterbi(_logp([1, 2, 5, 0, 5, 3, 4]), [1, 2, 5, 5, 3, 4], opcionales=[(2, 4)])
    assert [x and x[0] for x in suena] == [0, 1, 2, 4, 5, 6]


def test_un_coro_al_principio_o_al_final_tambien_se_salta():
    r = viterbi(
        _logp([0, 0, 1, 1, 2, 2, 0, 0], otros=0.001), [5, 1, 2, 5], opcionales=[(0, 1), (3, 4)]
    )
    assert [x is None for x in r] == [True, False, False, True]


def test_montar_deja_nulo_el_coro_saltado_y_la_confianza_es_de_la_voz_principal():
    logp = _logp([1, 1, 2, 2, 0, 0, 0, 3, 3], otros=0.001)
    db = np.full(18, -20.0)
    r = montar(logp, db, [[[1], [2], [5, 5]], [[3]]], 20, coros=[{2}, set()])
    assert r[0]["palabras"][2] is None
    assert r[0]["confianza"] == pytest.approx(0.995)
    assert r[1]["inicio_ms"] == 140


def test_una_linea_entera_de_coro_a_la_vez_se_busca_sola():
    # El coro 5 suena dentro de la segunda línea: no cabe en el orden, pero se encuentra.
    logp = _logp([1, 1, 2, 2, 0, 3, 5, 3, 4, 4])
    r = montar(
        logp, np.full(20, -20.0), [[[1], [2]], [[5]], [[3], [4]]], 20, coros=[set(), {0}, set()]
    )
    assert r[1]["inicio_ms"] == 120
    assert r[0]["inicio_ms"] == 0 and r[2]["palabras"][1]["inicio_ms"] == 160


def test_voz_sin_letra_senala_lo_que_articula():
    letra = [{"inicio_ms": 0, "fin_ms": 1000}]
    canto = [1, 2, 3, 4, 5] * 10  # 1 s a 20 ms por trama
    silencio = ([0] * 50, -80.0)

    def tramos(resto: tuple[list[int], float]) -> list[dict]:
        partes = [(canto, -20.0), silencio, resto, silencio]
        logp = np.concatenate([_logp(s) for s, _ in partes])
        db = np.concatenate([np.full(len(s) * 2, nivel) for s, nivel in partes])
        return voz_sin_letra(logp, db, letra, 20)

    assert tramos((canto, -20.0)) == [{"desde_ms": 2000, "hasta_ms": 3000}]
    # Un «oh» largo y fuerte cuenta; flojo (un eco) o sin sonidos (una respiración), no.
    oh = [0] * 5 + [1] * 20 + [0] * 5 + [2] * 20
    assert len(tramos((oh, -20.0))) == 1
    assert tramos((oh, -35.0)) == []
    assert tramos(([0] * 50, -20.0)) == []
    assert tramos((canto[:20], -20.0)) == []


def test_silencios_de_un_segundo_o_mas():
    db = np.concatenate([np.full(100, -20.0), np.full(150, -80.0), np.full(100, -20.0)])
    assert silencios(db) == [{"desde_ms": 1000, "hasta_ms": 2500}]
    assert silencios(np.concatenate([db[:100], db[100:180], db[:100]])) == []


def test_ventanas_alinea_dentro_del_tramo_y_un_tramo_malo_no_estropea_los_demas():
    audio = np.random.default_rng(0).normal(0, 0.1, 16000 * 3).astype(np.float32)

    def modelo(trozo: np.ndarray) -> np.ndarray:
        assert len(trozo) <= 16000
        return _logp([1, 1, 2, 2, 0, 0])

    ids = [[[1], [2]], [[1, 2, 3, 4, 5, 1, 2, 3]]]
    r = alinear_ventanas(audio, modelo, ids, [[1000, 2000], [2000, 3000]], 20)
    assert (r[0]["inicio_ms"], r[0]["palabras"][1]["inicio_ms"]) == (1000, 1040)
    assert r[1]["inicio_ms"] is None and r[1]["palabras"] == [None]


@pytest.mark.parametrize(
    "mas",
    [
        [{"coro": [2]}],
        [{"coro": "0"}],
        [{"ventana": [5, 5]}],
        [{"ventana": [0]}],
        [{"ventana": [0, 10]}, {}],
    ],
)
def test_argumentos_de_coro_y_ventana(mas):
    lineas = [
        {"id": str(i), "idioma": "es", "palabras": ["a", "b"], **x} for i, x in enumerate(mas)
    ]
    with pytest.raises(ArgumentosNoValidos):
        alinear_letra({"entrada": "/v", "modelo_dir": "/m", "dispositivo": "cpu", "lineas": lineas})


def test_un_silencio_corto_dentro_de_la_ultima_palabra_cierra_la_linea():
    from shinobi_worker.alineacion import Palabra, fin_de_linea

    # Suena 500 ms, calla 600 ms y vuelve a sonar: menos que un silencio de los que se comunican.
    db = np.concatenate([np.full(50, -10.0), np.full(60, -90.0), np.full(90, -10.0)])
    assert fin_de_linea(db, Palabra(0, 2000, 0.9), 2000) <= 600
