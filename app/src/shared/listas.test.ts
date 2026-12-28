import { describe, expect, it } from 'vitest'
import {
  aplicarALista,
  ErrorLista,
  ID_FAVORITOS,
  operacionListaSchema,
  ordenarListas,
  unirListas,
  type Lista
} from './listas'

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const lista = (n: number, nombre: string, ...canciones: string[]): Lista => ({
  id: uuid(n),
  nombre,
  canciones
})
const nunca = (): string => {
  throw new Error('no debe crear')
}

describe('listas', () => {
  it('«Favoritos» existe siempre y va la primera', () => {
    expect(ordenarListas([lista(1, 'Fiesta', 'a', 'a')])).toEqual([
      { id: ID_FAVORITOS, nombre: 'Favoritos', canciones: [] },
      lista(1, 'Fiesta', 'a')
    ])
  })
  it('crear, y un nombre repetido se rechaza sin mirar mayúsculas', () => {
    const r = aplicarALista(
      ordenarListas([]),
      { tipo: 'crear', nombre: 'Fiesta', canciones: ['a'] },
      () => uuid(1)
    )
    expect(r[1]).toEqual(lista(1, 'Fiesta', 'a'))
    for (const nombre of ['FIESTA', 'favoritos']) {
      expect(() => aplicarALista(r, { tipo: 'crear', nombre, canciones: [] }, nunca)).toThrow(
        ErrorLista
      )
    }
  })
  it('agregar no repite; quitar y mover conservan el orden', () => {
    const id = uuid(1)
    const l = [lista(1, 'F', 'a', 'b', 'c')]
    const canciones = (r: Lista[]) => r[0]!.canciones.join('')
    expect(canciones(aplicarALista(l, { tipo: 'agregar', id, canciones: ['b', 'd'] }, nunca))).toBe(
      'abcd'
    )
    expect(canciones(aplicarALista(l, { tipo: 'quitar', id, canciones: ['a'] }, nunca))).toBe('bc')
    const mover = (cancion: string, antesDe: string | null) =>
      canciones(aplicarALista(l, { tipo: 'mover', id, cancion, antesDe }, nunca))
    expect(mover('c', 'a')).toBe('cab')
    expect(mover('a', null)).toBe('bca')
    expect(canciones(l)).toBe('abc')
  })
  it('«Favoritos» no se renombra ni se elimina', () => {
    for (const op of [
      { tipo: 'eliminar', id: ID_FAVORITOS },
      { tipo: 'renombrar', id: ID_FAVORITOS, nombre: 'Otro' }
    ]) {
      expect(operacionListaSchema.safeParse(op).success).toBe(false)
    }
  })
  it('una copia se une por nombre, con los ids de aquí, y sin listas vacías', () => {
    const r = unirListas(
      [lista(1, 'Fiesta', 'x')],
      [
        { id: ID_FAVORITOS, nombre: 'Favoritos', canciones: ['a'] },
        lista(7, 'fiesta', 'a', 'perdida'),
        lista(8, 'Nueva', 'b'),
        lista(9, 'Sin nada', 'perdida')
      ],
      new Map([
        ['a', 'x2'],
        ['b', 'b']
      ]),
      () => uuid(5)
    )
    expect(r).toEqual([
      { id: ID_FAVORITOS, nombre: 'Favoritos', canciones: ['x2'] },
      lista(1, 'Fiesta', 'x', 'x2'),
      lista(5, 'Nueva', 'b')
    ])
  })
})
