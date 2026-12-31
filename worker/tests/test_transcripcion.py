"""Montaje del borrador de la letra, sin modelo (ADR 0047)."""

import numpy as np
import pytest

from shinobi_worker.errores import ArgumentosNoValidos
from shinobi_worker.transcripcion import (
    PalabraOida,
    en_lineas,
    en_tramos,
    huecos,
    tramos_con_voz,
    transcribir_voz,
)


def _p(texto: str, inicio: float, fin: float, seguridad: float = 0.9, abre: bool = False):
    return PalabraOida(texto, inicio, fin, seguridad, abre)


def test_corta_por_pausa_segmento_y_largo():
    r = en_lineas(
        [
            _p("hola", 0, 0.5),
            _p("luna,", 0.6, 1),
            _p("ven", 2, 2.4),
            _p("aquí.", 2.4, 3, abre=True),
        ]
    )
    assert [x["texto"] for x in r] == ["Hola luna", "Ven", "Aquí"]
    assert (r[0]["inicio_ms"], r[0]["fin_ms"]) == (0, 1000)
    largas = en_lineas([_p("palabra", i * 0.3, i * 0.3 + 0.3) for i in range(12)])
    assert all(len(x["texto"]) <= 42 for x in largas) and len(largas) == 3


def test_marca_dudosas_y_descarta_signos_y_bucles():
    r = en_lineas([_p("♪", 0, 1), _p("eh", 2, 3, 0.2)])
    assert [(x["texto"], x["dudosa"]) for x in r] == [("Eh", True)]
    assert len(en_lineas([_p("gracias", i * 2, i * 2 + 1) for i in range(20)])) == 4


def test_huecos_solo_donde_suena_la_voz():
    db = np.full(2000, -90.0)
    db[0:200] = db[1000:1400] = -10
    suena = tramos_con_voz(db)
    assert huecos([_p("a", 0, 2), _p("b", 18, 19)], suena) == [(2, 18)]
    assert huecos([_p("a", 0, 14)], suena) == []


def test_silencio_total():
    assert not tramos_con_voz(np.full(100, -140.0)).any()
    assert en_lineas([]) == []


def test_en_tramos_solo_lo_de_dentro_y_sin_frases_inventadas():
    """ADR 0049: en un silencio el modelo escribe despedidas de video."""
    oido = [
        (0, [_p("antes", 6, 6.4), _p("vuelve", 10, 10.5), _p("luna", 10.6, 11)]),
        (1, [_p("Suscríbete", 20, 20.5), _p("al", 20.5, 20.6), _p("canal", 20.6, 21)]),
        (2, []),
    ]
    r = en_tramos(oido, [[10_000, 11_000], [20_000, 21_000], [30_000, 31_000]])
    assert [(x["tramo"], x["texto"]) for x in r] == [(0, "Vuelve luna")]


@pytest.mark.parametrize("tramos", [[], [[5, 5]], [[0]], [["0", 1]], "x"])
def test_tramos_no_validos(tramos):
    with pytest.raises(ArgumentosNoValidos):
        transcribir_voz(
            {
                "entrada": "/v",
                "modelo_dir": "/m",
                "dispositivo": "cpu",
                "idioma": "es",
                "tramos": tramos,
            }
        )
