import { describe, expect, it } from 'vitest'
import { buscarEnsayo, commitsEquivalentes, type Git } from './ensayo.mjs'

const [FUSION, MAIN, DEVELOP] = ['a', 'b', 'c'].map((c) => c.repeat(40)) as [string, string, string]

/** Commit de fusión en `main` con dos padres; `arboles` da el árbol de cada commit. */
function git(arboles: Record<string, string>): Git {
  return ([orden, ...resto]) => {
    if (orden === 'rev-list') return [FUSION, MAIN, DEVELOP].join(' ')
    return arboles[resto[0]!.replace('^{tree}', '')]!
  }
}
const IGUALES = git({ [FUSION]: 'x', [MAIN]: 'viejo', [DEVELOP]: 'x' })

const artefactos = (sha: string, sistemas: string[], expired = false) => ({
  artifacts: sistemas.map((so) => ({
    name: `shinobi-karaoke-1.0.0-${sha.slice(0, 7)}-${so}`,
    expired
  }))
})

/** API con ensayos por commit y artefactos por ejecución. */
function api(ensayos: Record<string, number[]>, porEjecucion: Record<number, unknown>) {
  return (ruta: string): unknown => {
    const ejecucion = /runs\/(\d+)\/artifacts/.exec(ruta)?.[1]
    if (ejecucion) return porEjecucion[Number(ejecucion)]
    expect(ruta).toContain('event=workflow_dispatch&branch=develop&status=success')
    const sha = /head_sha=([0-9a-f]+)/.exec(ruta)![1]!
    return { workflow_runs: (ensayos[sha] ?? []).map((id) => ({ id })) }
  }
}
const buscar = (g: Git, a: (ruta: string) => unknown) =>
  buscarEnsayo({ version: '1.0.0', commit: 'HEAD', repo: 'o/r', git: g, api: a })

describe('ensayo que publica una etiqueta', () => {
  it('solo valen los padres con los mismos archivos', () => {
    expect(commitsEquivalentes('HEAD', IGUALES)).toEqual([FUSION, DEVELOP])
    const distintos = git({ [FUSION]: 'x', [MAIN]: 'viejo', [DEVELOP]: 'y' })
    expect(commitsEquivalentes('HEAD', distintos)).toEqual([FUSION])
  })

  it('encuentra el ensayo de develop y salta los que no tienen los dos instaladores', () => {
    const a = api(
      { [DEVELOP]: [9, 8] },
      { 9: artefactos(DEVELOP, ['macos']), 8: artefactos(DEVELOP, ['macos', 'windows']) }
    )
    expect(buscar(IGUALES, a)).toEqual({ sha: DEVELOP, ejecucion: 8 })
  })

  it('falla si el código cambió después del ensayo', () => {
    const distintos = git({ [FUSION]: 'x', [MAIN]: 'viejo', [DEVELOP]: 'y' })
    const a = api({ [DEVELOP]: [8] }, { 8: artefactos(DEVELOP, ['macos', 'windows']) })
    expect(() => buscar(distintos, a)).toThrow(/No hay un ensayo en verde/)
  })

  it('falla si los instaladores caducaron', () => {
    const a = api({ [DEVELOP]: [8] }, { 8: artefactos(DEVELOP, ['macos', 'windows'], true) })
    expect(() => buscar(IGUALES, a)).toThrow(/ya no guarda sus instaladores/)
  })
})
