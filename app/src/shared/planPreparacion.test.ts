import { describe, expect, it } from 'vitest'
import { FUNCIONES } from './funciones'
import { opcionesDeVoz, planDePreparacion, type EleccionPreparacion } from './planPreparacion'

const base: EleccionPreparacion = {
  tipo: 'voz',
  letra: 'buscar',
  transcribirSiFalta: true,
  sincronizar: true,
  idioma: null,
  mezclaIdiomas: false
}
const pasos = (e: Partial<EleccionPreparacion>, f: Parameters<typeof planDePreparacion>[1]) =>
  planDePreparacion({ ...base, ...e }, f)

describe('planDePreparacion', () => {
  it('con todas las funciones: separa, busca (o transcribe) y sincroniza', () => {
    expect(pasos({}, FUNCIONES)).toEqual({
      pasos: [
        { paso: 'separar' },
        { paso: 'buscar_letra', siFalta: 'transcribir' },
        { paso: 'sincronizar', porLinea: false },
        { paso: 'revisar' }
      ],
      faltan: []
    })
  })
  it('solo con la separación hace lo mismo que hasta ahora', () => {
    expect(pasos({}, ['separar'])).toEqual({
      pasos: [
        { paso: 'separar' },
        { paso: 'buscar_letra', siFalta: 'pedir' },
        { paso: 'tiempos', de: 'letra_encontrada' },
        { paso: 'revisar' }
      ],
      faltan: []
    })
  })
  it('una canción con voz sin la separación lo dice', () => {
    expect(pasos({}, []).faltan).toEqual(['separar'])
    expect(pasos({ letra: 'transcribir' }, []).faltan).toEqual(['separar', 'transcribir'])
  })
  it('un instrumental nunca usa la voz, aunque esté todo instalado', () => {
    const p = pasos({ tipo: 'instrumental', letra: 'transcribir' }, FUNCIONES)
    expect(p.faltan).toEqual([])
    expect(p.pasos.map((x) => x.paso)).toEqual(['buscar_letra', 'tiempos', 'revisar'])
    expect(p.pasos[0]).toEqual({ paso: 'buscar_letra', siFalta: 'pedir' })
  })
  it('un karaoke en video no se prepara', () => {
    expect(pasos({ tipo: 'video' }, [])).toEqual({ pasos: [], faltan: [] })
  })
  it('letra pegada: sincroniza si puede; si no, los tiempos se marcan en el editor', () => {
    expect(pasos({ letra: 'pegar' }, FUNCIONES).pasos[2]?.paso).toBe('sincronizar')
    expect(pasos({ letra: 'pegar' }, ['separar']).pasos[2]).toEqual({
      paso: 'tiempos',
      de: 'editor'
    })
  })
  it('mezcla de idiomas: la sincronía va línea por línea', () => {
    expect(pasos({ idioma: 'es', mezclaIdiomas: true }, FUNCIONES).pasos).toContainEqual({
      paso: 'sincronizar',
      porLinea: true
    })
  })
  it('en otro idioma ni transcribe ni sincroniza', () => {
    const p = pasos({ idioma: 'otro', letra: 'transcribir' }, FUNCIONES).pasos
    expect(p.map((x) => x.paso)).toEqual(['separar', 'buscar_letra', 'tiempos', 'revisar'])
    expect(opcionesDeVoz('voz', 'otro', FUNCIONES)).toEqual({
      transcribir: false,
      sincronizar: false
    })
    expect(opcionesDeVoz('voz', 'pt', FUNCIONES)).toEqual({ transcribir: true, sincronizar: true })
  })
})
