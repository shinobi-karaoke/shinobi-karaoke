import { describe, expect, it } from 'vitest'
import { apoyosSugeridos } from '@shared/apoyo'
import { separando } from '@shared/__fixtures__'
import type { Letra } from '@shared/letra'
import {
  aparienciaPropia,
  estadoInicial,
  reducirEditor,
  type AccionEditor,
  type EstadoEditor
} from './estado'

const linea = (id: string, texto: string, a: number, b: number) => ({
  id,
  tipo: 'linea' as const,
  texto,
  inicio_ms: a,
  fin_ms: b,
  palabras: null
})
const LETRA: Letra = {
  origen: 'manual',
  lrclib_id: null,
  offset_ms: 0,
  lineas: [
    linea('a', 'luna de papel (de papel)', 1000, 3000),
    linea('b', '(eh, eh)', 3500, 4500),
    linea('c', 'canta el río', 9000, 11_000)
  ],
  voz_sin_letra: [
    {
      desde_ms: 5000,
      hasta_ms: 7000,
      propuestas: [
        {
          texto: 'vuelve ya',
          inicio_ms: 5000,
          fin_ms: 7000,
          confianza: 0.6,
          palabras: [null, null]
        }
      ]
    }
  ]
}
const inicial = (): EstadoEditor =>
  estadoInicial({ letra: LETRA, apariencia: aparienciaPropia(separando().estilo) }, 'a')
const aplicar = (e: EstadoEditor, ...acciones: AccionEditor[]) => acciones.reduce(reducirEditor, e)
const letra = (e: EstadoEditor) => e.actual.letra

describe('letra completa en el editor (ADR 0049)', () => {
  it('cada acción se deshace en un paso', () => {
    const e0 = inicial()
    const acciones: AccionEditor[] = [
      { tipo: 'palabras_coro', id: 'a', indices: [3, 4], ahora: 0 },
      { tipo: 'seccion', id: 'c', seccion: 'estribillo', ahora: 0 },
      { tipo: 'secciones', secciones: new Map([['a', 'intro' as const]]), ahora: 0 },
      { tipo: 'descartar_voz', desdeMs: 5000, ahora: 0 },
      { tipo: 'propuestas_voz', porTramo: new Map([[5000, []]]), ahora: 0 },
      {
        tipo: 'aceptar_propuesta',
        desdeMs: 5000,
        indice: 0,
        texto: 'vuelve ya',
        coro: false,
        idNuevo: 'n',
        duracionMs: 60_000,
        ahora: 0
      }
    ]
    for (const accion of acciones) {
      const e1 = aplicar(e0, accion)
      expect(letra(e1), accion.tipo).not.toEqual(LETRA)
      expect(letra(aplicar(e1, { tipo: 'deshacer' })), accion.tipo).toEqual(LETRA)
    }
  })

  it('aceptar añade la línea, la selecciona y no toca las demás', () => {
    const e = aplicar(inicial(), {
      tipo: 'aceptar_propuesta',
      desdeMs: 5000,
      indice: 0,
      texto: 'vuelve ya',
      coro: true,
      idNuevo: 'n',
      duracionMs: 60_000,
      ahora: 0
    })
    expect(letra(e).lineas.map((l) => l.id)).toEqual(['a', 'b', 'n', 'c'])
    expect(letra(e).lineas[2]!.parte).toBe('coro')
    expect(letra(e).lineas.filter((l) => l.id !== 'n')).toEqual(LETRA.lineas)
    expect(e.seleccion).toBe('n')
    expect(e.seleccionadas).toEqual(['n'])
    // Al deshacer, la línea ya no existe: la selección no puede quedarse en ella.
    const d = aplicar(e, { tipo: 'deshacer' })
    expect([d.seleccion, d.seleccionadas, d.ancla]).toEqual(['c', ['c'], 'c'])
  })

  it('«Marcarlo como coro» marca las líneas enteras y lo de dentro de las demás, en un paso', () => {
    const e = aplicar(inicial(), { tipo: 'marcar_como_coro', ahora: 0 })
    expect(letra(e).lineas.map((l) => [l.parte, l.palabras_coro])).toEqual([
      [undefined, [[3, 5]]],
      ['coro', undefined],
      [undefined, undefined]
    ])
    expect(apoyosSugeridos(letra(e).lineas).size).toBe(0)
    expect(letra(aplicar(e, { tipo: 'deshacer' }))).toEqual(LETRA)
  })
})
