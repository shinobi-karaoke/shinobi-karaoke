import { describe, expect, it } from 'vitest'
import type { ElementoLetra, Letra } from './letra'
import { marcarSeccion, partesDeCancion, sugerirPartes } from './partesCancion'

/** Un renglón vacío es una pausa. */
function letra(texto: string): Letra {
  const lineas = texto.split('/').map((t, i): ElementoLetra => {
    const vacia = t.trim() === ''
    return {
      id: `l${i}`,
      tipo: vacia ? 'pausa' : 'linea',
      texto: t.trim(),
      inicio_ms: vacia ? null : i * 3000,
      fin_ms: null,
      palabras: null
    }
  })
  return { origen: 'manual', lrclib_id: null, offset_ms: 0, lineas }
}
const sugeridas = (l: Letra) => [...sugerirPartes(l)].sort().map(([id, s]) => `${id} ${s}`)

describe('partes de la canción', () => {
  it('el estribillo es lo que vuelve; lo demás, estrofas, puente y final', () => {
    const l = letra(
      'a1/a2//Sube, luna/baja, sol//b1/b2//sube luna/baja sol//p1/p2//Sube luna/baja sol//f'
    )
    expect(sugeridas(l)).toEqual([
      'l0 estrofa',
      'l12 puente',
      'l15 estribillo',
      'l18 final',
      'l3 estribillo',
      'l6 estrofa',
      'l9 estribillo'
    ])
  })

  it('sin nada que se repita, o solo un «oh, oh» seguido, no propone nada', () => {
    expect(sugeridas(letra('a/b/c//d/e'))).toEqual([])
    expect(sugeridas(letra('oh oh/oh oh/oh oh/oh oh/fin'))).toEqual([])
  })

  it('numera las estrofas y acaba cada parte en su última línea', () => {
    let l = letra('a/b/c/d/e')
    for (const [id, s] of [
      ['l0', 'estrofa'],
      ['l2', 'estribillo'],
      ['l3', 'estrofa']
    ] as const)
      l = marcarSeccion(l, id, s)
    const p = partesDeCancion(l, 60_000)
    expect(p.map((x) => [x.seccion, x.numero, x.inicioMs, x.finMs])).toEqual([
      ['estrofa', 1, 0, 6000],
      ['estribillo', null, 6000, 9000],
      ['estrofa', 2, 9000, 17_000]
    ])
    expect(marcarSeccion(l, 'l0', null).lineas[0]!.seccion).toBeUndefined()
  })
})
