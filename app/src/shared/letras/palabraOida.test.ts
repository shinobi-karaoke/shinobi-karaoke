import { describe, expect, it } from 'vitest'
import type { ElementoLetra, Letra } from '../letra'
import { comoEstabaEscrita, usarPalabraOida } from './palabraOida'

const linea = (id: string, texto: string, inicio: number): ElementoLetra => ({
  id,
  tipo: 'linea',
  texto,
  inicio_ms: inicio,
  fin_ms: inicio + texto.split(' ').length * 500,
  palabras: texto
    .split(' ')
    .map((t, i) => ({ texto: t, inicio_ms: inicio + i * 500, fin_ms: inicio + i * 500 + 400 })),
  origen_palabras: 'auto'
})
const letra = (...lineas: ElementoLetra[]): Letra => ({
  origen: 'manual',
  lrclib_id: null,
  offset_ms: 0,
  lineas
})
const DUR = 60_000

describe('comoEstabaEscrita', () => {
  it('conserva la puntuación y la mayúscula de lo escrito, no las de lo oído', () => {
    expect(comoEstabaEscrita('(Lunar,', 'solar.')).toBe('(Solar,')
    expect(comoEstabaEscrita('lunar', 'Solar!')).toBe('solar')
    expect(comoEstabaEscrita('compañía', ' estoy  aislado,')).toBe('estoy aislado')
  })
})

describe('usarPalabraOida', () => {
  it('cambia la palabra sin mover los tiempos', () => {
    const l = letra(linea('a', 'la luna lunar brilla', 1000))
    const r = usarPalabraOida(l, { ms: 2010, escrita: 'lunar', oida: 'solar' }, DUR)!
    expect(r.lineas[0]!.texto).toBe('la luna solar brilla')
    expect(r.lineas[0]!.palabras).toEqual(
      l.lineas[0]!.palabras!.map((p, i) => (i === 2 ? { ...p, texto: 'solar' } : p))
    )
    expect(r.lineas[0]).toMatchObject({ inicio_ms: 1000, fin_ms: 3000, origen_palabras: 'auto' })
  })

  it('con otro número de palabras reparte solo ese tramo', () => {
    const l = letra(linea('a', 'la luna lunar brilla', 1000))
    const p = usarPalabraOida(l, { ms: 2000, escrita: 'lunar', oida: 'sol y mar' }, DUR)!.lineas[0]!
      .palabras!
    expect(p.map((x) => x.texto)).toEqual(['la', 'luna', 'sol', 'y', 'mar', 'brilla'])
    expect([p[2]!.inicio_ms, p[4]!.fin_ms]).toEqual([2000, 2400])
    expect(
      p.every((x, i) => x.fin_ms > x.inicio_ms && (i === 0 || x.inicio_ms >= p[i - 1]!.fin_ms))
    ).toBe(true)
    const una = usarPalabraOida(l, { ms: 1500, escrita: 'luna lunar', oida: 'marea' }, DUR)!
    expect(una.lineas[0]!.palabras![1]).toEqual({ texto: 'marea', inicio_ms: 1500, fin_ms: 2400 })
  })

  it('si no caben, la línea se queda sin tiempos por palabra y conserva los suyos', () => {
    const a = linea('a', 'la luna', 1000)
    a.palabras![1] = { texto: 'luna', inicio_ms: 1500, fin_ms: 1530 }
    const r = usarPalabraOida(letra(a), { ms: 1500, escrita: 'luna', oida: 'sol y mar' }, DUR)!
    expect(r.lineas[0]).toMatchObject({ palabras: null, inicio_ms: 1000, fin_ms: 2000 })
    expect(r.lineas[0]).not.toHaveProperty('origen_palabras')
  })

  it('en un estribillo repetido cambia solo la que se oyó, contando el desfase', () => {
    const l = {
      ...letra(linea('a', 'luna lunar', 1000), linea('b', 'luna lunar', 9000)),
      offset_ms: 300
    }
    const r = usarPalabraOida(l, { ms: 9800, escrita: 'lunar', oida: 'solar' }, DUR)!
    expect(r.lineas.map((x) => x.texto)).toEqual(['luna lunar', 'luna solar'])
  })

  it('las palabras de coro siguen en su sitio', () => {
    const a = {
      ...linea('a', 'la luna (oh oh)', 1000),
      palabras_coro: [[2, 4]] as [number, number][]
    }
    const r = usarPalabraOida(letra(a), { ms: 1500, escrita: 'luna', oida: 'sol y mar' }, DUR)!
    expect(r.lineas[0]!.palabras_coro).toEqual([[4, 6]])
  })

  it('null si la palabra ya no está ahí', () => {
    const l = letra(linea('a', 'la luna', 1000))
    expect(usarPalabraOida(l, { ms: 1500, escrita: 'lunar', oida: 'solar' }, DUR)).toBeNull()
    expect(usarPalabraOida(l, { ms: 30_000, escrita: 'luna', oida: 'solar' }, DUR)).toBeNull()
  })
})
