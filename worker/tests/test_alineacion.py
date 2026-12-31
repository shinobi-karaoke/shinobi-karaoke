"""Alineación sin modelo ni eSpeak: camino CTC, finales y montaje (ADR 0047)."""

import numpy as np
import pytest

from shinobi_worker.alineacion import Palabra, fin_de_linea, montar, viterbi
from shinobi_worker.errores import ArgumentosNoValidos, ErrorWorker
from shinobi_worker.fonemas import a_ids, limpiar


def _logp(simbolos: list[int], n: int = 6) -> np.ndarray:
    p = np.full((len(simbolos), n), 0.02)
    p[np.arange(len(simbolos)), simbolos] = 1 - 0.02 * (n - 1)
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
    from shinobi_worker.alineacion import alinear_letra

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
