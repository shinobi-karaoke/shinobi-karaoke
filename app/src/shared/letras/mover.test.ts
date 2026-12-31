import { describe, expect, it } from 'vitest'
import type { ElementoLetra, Letra } from '../letra'
import { validarInvariantesLetra } from '../letra'
import { moverLinea } from './mover'

const l = (id: string, inicio: number | null, fin: number | null, mas = {}): ElementoLetra => ({
  id,
  tipo: 'linea',
  texto: `texto ${id}`,
  inicio_ms: inicio,
  fin_ms: fin,
  palabras: null,
  ...mas
})
const pausa: ElementoLetra = {
  id: 'p',
  tipo: 'pausa',
  texto: '',
  inicio_ms: null,
  fin_ms: null,
  palabras: null
}
const letra = (...lineas: ElementoLetra[]): Letra => ({
  origen: 'manual',
  lrclib_id: null,
  offset_ms: 0,
  lineas
})
const DUR = 60_000

describe('moverLinea', () => {
  it('sin tiempos en una de las dos, cada una conserva los suyos', () => {
    const r = moverLinea(
      letra(l('a', 1000, 2000), l('b', null, null, { parte: 'coro' })),
      'b',
      -1,
      DUR
    )
    if (!r.letra) throw new Error('no se movió')
    expect(r.intercambio).toBe(false)
    expect(r.letra.lineas.map((x) => [x.id, x.inicio_ms, x.fin_ms])).toEqual([
      ['b', null, null],
      ['a', 1000, 2000]
    ])
    expect(r.letra.lineas[0]!.parte).toBe('coro')
  })

  it('con tiempos en las dos, intercambian su sitio y las palabras siguen a su texto', () => {
    const palabras = [
      { texto: 'texto', inicio_ms: 1000, fin_ms: 1500 },
      { texto: 'a', inicio_ms: 1500, fin_ms: 2000 }
    ]
    const antes = letra(
      l('a', 1000, 2000, { palabras, origen_palabras: 'manual', origen_inicio: 'manual' }),
      l('b', 3000, 5000, { espera: 'cuenta' })
    )
    const r = moverLinea(antes, 'a', 1, DUR)
    if (!r.letra) throw new Error('no se movió')
    expect(r.intercambio).toBe(true)
    const [b, a] = r.letra.lineas
    expect([b!.id, b!.inicio_ms, b!.fin_ms, b!.origen_inicio]).toEqual(['b', 1000, 2000, 'manual'])
    expect([a!.id, a!.inicio_ms, a!.fin_ms, a!.espera]).toEqual(['a', 3000, 5000, 'cuenta'])
    expect(a!.palabras!.map((p) => [p.inicio_ms, p.fin_ms])).toEqual([
      [3000, 4000],
      [4000, 5000]
    ])
    expect(b!.espera).toBeUndefined()
    expect(validarInvariantesLetra(r.letra.lineas)).toEqual([])
    expect(antes.lineas[0]!.id).toBe('a')
  })

  it('salta la pausa y la deja en su sitio', () => {
    const r = moverLinea(letra(l('a', null, null), pausa, l('b', null, null)), 'b', -1, DUR)
    expect(r.letra?.lineas.map((x) => x.id)).toEqual(['b', 'p', 'a'])
  })

  it('en los extremos no hace nada', () => {
    const una = letra(l('a', null, null), l('b', null, null))
    expect(moverLinea(una, 'a', -1, DUR)).toEqual({ letra: null, motivo: 'extremo' })
    expect(moverLinea(una, 'b', 1, DUR)).toEqual({ letra: null, motivo: 'extremo' })
  })
})
