import { describe, expect, it } from 'vitest'
import {
  validarInvariantesLetra,
  type ElementoLetra,
  type Letra,
  type PropuestaVoz
} from '../letra'
import { aceptarPropuesta, descartarHueco, huecosVigentes, ponerPropuestas } from './completar'

const linea = (id: string, a: number, b: number | null, mas: Partial<ElementoLetra> = {}) =>
  ({
    id,
    tipo: 'linea',
    texto: id,
    inicio_ms: a,
    fin_ms: b,
    palabras: null,
    ...mas
  }) as ElementoLetra
const propuesta = (texto: string, a: number, b: number): PropuestaVoz => {
  const n = texto.split(' ').length
  const paso = (b - a) / n
  return {
    texto,
    inicio_ms: a,
    fin_ms: b,
    confianza: 0.7,
    palabras: Array.from({ length: n }, (_, i) => ({
      inicio_ms: Math.round(a + i * paso),
      fin_ms: Math.round(a + (i + 1) * paso)
    }))
  }
}
const LETRA: Letra = {
  origen: 'manual',
  lrclib_id: null,
  offset_ms: 500,
  lineas: [linea('uno', 1000, 3000), linea('dos', 9000, 11_000)],
  voz_sin_letra: [
    { desde_ms: 4500, hasta_ms: 7500, propuestas: [propuesta('vuelve la luna', 4500, 7500)] },
    { desde_ms: 20_000, hasta_ms: 22_000 }
  ]
}
const base = { desdeMs: 4500, indice: 0, coro: false, idNuevo: 'n', duracionMs: 60_000 }

describe('voz sin letra', () => {
  it('añade la línea en su sitio, en tiempo de letra, sin tocar las demás', () => {
    const { letra } = aceptarPropuesta(LETRA, { ...base, texto: ' vuelve la  luna ' })
    expect(letra!.lineas.map((l) => l.id)).toEqual(['uno', 'n', 'dos'])
    expect(letra!.lineas[1]).toMatchObject({
      texto: 'vuelve la luna',
      inicio_ms: 4000,
      fin_ms: 7000,
      origen_palabras: 'auto',
      alineacion: { confianza: 0.7 }
    })
    expect([letra!.lineas[0], letra!.lineas[2]]).toEqual(LETRA.lineas)
    expect(letra!.voz_sin_letra).toEqual([LETRA.voz_sin_letra![1]])
    expect(validarInvariantesLetra(letra!.lineas, letra!)).toEqual([])
  })

  it('corregida: conserva los tiempos por palabra solo si hay las mismas', () => {
    const misma = aceptarPropuesta(LETRA, { ...base, texto: 'vuelve la cuna' }).letra!
    expect(misma.lineas[1]!.palabras!.map((p) => p.texto)).toEqual(['vuelve', 'la', 'cuna'])
    const otra = aceptarPropuesta(LETRA, { ...base, texto: 'y vuelve la luna' }).letra!
    expect(otra.lineas[1]!.palabras).toBeNull()
  })

  it('como coro puede sonar encima de otra línea; como voz principal, no', () => {
    const l: Letra = { ...LETRA, lineas: [linea('uno', 1000, 8000), linea('dos', 9000, 11_000)] }
    expect(aceptarPropuesta(l, { ...base, texto: 'eh' }).letra).toBeNull()
    const coro = aceptarPropuesta(l, { ...base, texto: 'eh', coro: true }).letra!
    expect(coro.lineas[1]).toMatchObject({ parte: 'coro', inicio_ms: 4000 })
  })

  it('un texto vacío o una propuesta que ya no está no cambian nada', () => {
    expect(aceptarPropuesta(LETRA, { ...base, texto: '  ' }).letra).toBeNull()
    expect(aceptarPropuesta(LETRA, { ...base, indice: 3, texto: 'x' }).letra).toBeNull()
  })

  it('un tramo cubierto por una línea deja de salir', () => {
    expect(huecosVigentes(LETRA, 60_000)).toHaveLength(2)
    const l = {
      ...LETRA,
      lineas: [...LETRA.lineas.slice(0, 1), linea('m', 4000, 7000), LETRA.lineas[1]!]
    }
    expect(huecosVigentes(l, 60_000).map((h) => h.desde_ms)).toEqual([20_000])
  })

  it('anota propuestas y descarta una o el tramo entero', () => {
    const con = ponerPropuestas(LETRA, new Map([[20_000, []]]))
    expect(con.voz_sin_letra![1]!.propuestas).toEqual([])
    const sin = descartarHueco(descartarHueco(con, 20_000), 4500, 0)
    expect('voz_sin_letra' in sin).toBe(false)
  })
})
