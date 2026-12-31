import { describe, expect, it } from 'vitest'
import type { Espera, EsperaHueco } from '@shared/espera'
import type { ElementoLetra } from '@shared/letra'
import { fotogramaEn } from './render'

const l = (id: string, inicio: number, fin: number, espera?: EsperaHueco): ElementoLetra => ({
  id,
  tipo: 'linea',
  texto: id,
  inicio_ms: inicio,
  fin_ms: fin,
  palabras: null,
  ...(espera && { espera })
})
const PUNTOS: Espera = {
  puntos: true,
  barra: false,
  cuenta: false,
  primera_entrada: true,
  umbral_ms: 4000
}
const en = (lineas: ElementoLetra[], t: number, espera = PUNTOS) =>
  fotogramaEn({ lineas }, t, { duracionMs: 90_000, titulo: 'T', artista: 'A', espera })
const visible = (f: ReturnType<typeof en>) => f.lineas.some((x) => x.retirada > 0)

describe('comodín de un hueco', () => {
  it('el propio sale aunque el hueco no llegue al umbral', () => {
    expect(en([l('a', 5000, 7000), l('b', 9000, 11_000)], 8000).espera).toBeNull()
    const f = en([l('a', 5000, 7000), l('b', 9000, 11_000, 'cuenta')], 8000)
    expect(f.espera).toMatchObject({ cuenta: 1, puntos: 0, barra: false })
  })

  it('«ninguna» lo quita solo en ese hueco', () => {
    const lineas = [l('a', 5000, 7000), l('b', 14_000, 15_000, 'ninguna'), l('c', 22_000, 24_000)]
    expect(en(lineas, 12_000).espera).toBeNull()
    expect(en(lineas, 20_000).espera).not.toBeNull()
  })
})

describe('silencio muy largo', () => {
  const lineas = [l('a', 5000, 7000), l('b', 30_000, 32_000)]

  it('quita la letra y la devuelve antes de cantar', () => {
    expect(visible(en(lineas, 8000))).toBe(true)
    expect(visible(en(lineas, 18_000))).toBe(false)
    expect(en(lineas, 18_000).espera).not.toBeNull()
    expect(visible(en(lineas, 27_000))).toBe(true)
  })

  it('no la quita si se apaga, sin indicador o en un hueco más corto', () => {
    expect(visible(en(lineas, 18_000, { ...PUNTOS, ocultar_letra: false }))).toBe(true)
    expect(visible(en([lineas[0]!, l('b', 30_000, 32_000, 'ninguna')], 18_000))).toBe(true)
    expect(visible(en([lineas[0]!, l('b', 16_000, 18_000)], 11_000))).toBe(true)
  })
})
