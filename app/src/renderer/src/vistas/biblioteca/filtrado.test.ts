import { agruparCanciones } from './agrupacion'
import {
  contarPorFiltro,
  etiquetasEnUso,
  filtrarCanciones,
  normalizarBusqueda,
  ordenarPorNota
} from './filtrado'
import { resumenPrueba } from './resumenPrueba'

const lista = resumenPrueba({ id: 'a', titulo: 'Canción', artista: 'Ñandú', estado: 'lista' })
const incompleta = resumenPrueba({
  id: 'b',
  titulo: 'Casi',
  estado: 'lista',
  incompleta: true,
  lineasSinSincronizar: 2
})
const borrador = resumenPrueba({ id: 'c', titulo: 'Borrador' })
const danada = resumenPrueba({ id: 'd', titulo: 'Rota', danada: true, motivo: 'json' })
const todas = [lista, incompleta, borrador, danada]

describe('filtrado', () => {
  it('normaliza mayúsculas, tildes y espacios', () => {
    expect(normalizarBusqueda('  CANCIÓN   Ñandú ')).toBe('cancion nandu')
  })

  it('"cancion" encuentra "Canción" y busca también por artista', () => {
    expect(filtrarCanciones(todas, 'todas', 'cancion').map((c) => c.id)).toEqual(['a'])
    expect(filtrarCanciones(todas, 'todas', 'NANDU').map((c) => c.id)).toEqual(['a'])
    expect(filtrarCanciones(todas, 'todas', '')).toHaveLength(4)
  })

  it('Listas incluye las incompletas y excluye dañadas; Borradores solo borradores', () => {
    expect(filtrarCanciones(todas, 'listas', '').map((c) => c.id)).toEqual(['a', 'b'])
    expect(filtrarCanciones(todas, 'borradores', '').map((c) => c.id)).toEqual(['c'])
  })

  it('cuenta por filtro (la lista incompleta cuenta en Listas)', () => {
    expect(contarPorFiltro(todas)).toEqual({ todas: 4, listas: 2, borradores: 1 })
  })

  it('B4: busca por palabras en título, artista y álbum con espacios repetidos', () => {
    const c = resumenPrueba({
      id: 'q',
      titulo: 'Bohemian',
      artista: 'Queen',
      album: 'Greatest Hits'
    })
    const otra = resumenPrueba({
      id: 'r',
      titulo: 'Fernando',
      artista: 'ABBA',
      album: 'Greatest Hits'
    })
    const ids = (q: string) => filtrarCanciones([c, otra], 'todas', q).map((x) => x.id)
    expect(ids('queen   greatest')).toEqual(['q'])
    expect(ids('HITS')).toEqual(['q', 'r'])
    expect(ids('greatest bohemian')).toEqual(['q'])
    expect(ids('queen fernando')).toEqual([])
  })

  it('mantiene visible la canción anclada aunque no coincida', () => {
    expect(filtrarCanciones(todas, 'todas', 'zzz', 'c').map((x) => x.id)).toEqual(['c'])
  })
})

describe('género, etiquetas e invitados (ADR 0039)', () => {
  const con = resumenPrueba({
    id: 'a',
    titulo: 'Tema',
    extra: { invitados: ['Sol Inventado'], genero: 'Balada', anio: 1999, etiquetas: ['Fiesta'] }
  })
  const sin = resumenPrueba({ id: 'b', titulo: 'Otro' })

  it('el buscador los encuentra y el filtro por etiqueta se suma', () => {
    for (const q of ['sol inventado', 'balada', '1999', 'fiesta tema'])
      expect(
        filtrarCanciones([con, sin], 'todas', q).map((c) => c.id),
        q
      ).toEqual(['a'])
    const porEtiqueta = (q: string) =>
      filtrarCanciones([con, sin], 'todas', q, null, null, 'fiesta').map((c) => c.id)
    expect(porEtiqueta('')).toEqual(['a'])
    expect(porEtiqueta('otro')).toEqual([])
  })

  it('las etiquetas en uso no se repiten por mayúsculas y los géneros agrupan', () => {
    const otra = resumenPrueba({
      id: 'c',
      extra: { etiquetas: ['fiesta', 'Dúo'], genero: 'balada' }
    })
    expect(etiquetasEnUso([con, sin, otra])).toEqual(['Dúo', 'Fiesta'])
    const todas = [con, sin, otra]
    const grupos = agruparCanciones(todas, todas, 'genero')
    expect(grupos.map((g) => [g.tipo, g.total])).toEqual([
      ['genero', 2],
      ['sinGenero', 1]
    ])
  })
})

describe('nota de calidad (ADR 0049)', () => {
  const con = (id: string, nota: 'buena' | 'repasar' | 'revisar', revisarMs: number) =>
    resumenPrueba({ id, calidad: { nota, revisarMs, segundaEscucha: true } })
  const canciones = [
    lista,
    con('buena', 'buena', 0),
    con('poco', 'revisar', 1000),
    con('mucho', 'revisar', 90_000),
    con('medio', 'repasar', 5000)
  ]

  it('filtra por nota, también las que no la tienen', () => {
    const ids = (n: 'revisar' | 'sin') =>
      filtrarCanciones(canciones, 'todas', '', null, null, null, n).map((c) => c.id)
    expect(ids('revisar')).toEqual(['poco', 'mucho'])
    expect(ids('sin')).toEqual(['a'])
  })

  it('ordena por lo que hay que revisar, sin nota al final', () => {
    expect(ordenarPorNota(canciones).map((c) => c.id)).toEqual([
      'mucho',
      'poco',
      'medio',
      'buena',
      'a'
    ])
  })
})
