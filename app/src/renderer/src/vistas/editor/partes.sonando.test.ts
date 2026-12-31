import { describe, expect, it } from 'vitest'
import type { Letra } from '@shared/letra'
import { accionDeTecla } from './atajos'
import { lineaQueSuena, versosIguales } from './partes'

const letra: Letra = {
  origen: 'manual',
  lrclib_id: null,
  offset_ms: 0,
  partes: {
    cantantes: [
      { id: 'c1', nombre: null },
      { id: 'c2', nombre: null }
    ]
  },
  lineas: [
    ['a', 'Vuela, farol', 1000, 3000],
    ['b', 'otra cosa', 6000, 8000],
    ['c', '¡Vuela farol!', 9000, 11_000]
  ].map(([id, texto, inicio_ms, fin_ms]) => ({
    id: id as string,
    tipo: 'linea' as const,
    texto: texto as string,
    inicio_ms: inicio_ms as number,
    fin_ms: fin_ms as number,
    palabras: null
  }))
}

describe('asignar mientras suena', () => {
  it('toma la línea que suena, o la recién terminada', () => {
    expect(lineaQueSuena(letra, 500, 20_000)).toBeNull()
    expect(lineaQueSuena(letra, 2000, 20_000)).toBe('a')
    expect(lineaQueSuena(letra, 4000, 20_000)).toBe('a')
    expect(lineaQueSuena(letra, 5000, 20_000)).toBeNull()
  })

  it('las teclas se leen por su posición', () => {
    const tecla = (key: string, code: string, mas = {}) =>
      accionDeTecla(
        { key, code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: true, ...mas },
        { enCampoTexto: false, sync: false, focoEn: 'otro' }
      )
    expect(tecla('"', 'Digit2')).toEqual({ tipo: 'parte_sonando', parte: 'c2' })
    expect(tecla('C', 'KeyC')).toEqual({ tipo: 'parte_sonando', parte: 'coro' })
    expect(tecla('2', 'Digit2', { shiftKey: false })).toEqual({ tipo: 'pista', pista: 'voz' })
  })
})

it('versosIguales no mira signos ni mayúsculas y omite las que ya son de esa parte', () => {
  expect(versosIguales(letra, ['a'], 'c2')).toEqual(['c'])
  expect(versosIguales(letra, ['a'], 'c1')).toEqual([])
})
