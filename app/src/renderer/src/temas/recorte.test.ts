import { recortar } from './recorte'

const temas = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}` }))
const ids = (n: number, siempre: (string | null)[] = []) =>
  recortar(temas(n), siempre).map((t) => t.id)

describe('recortar', () => {
  it('deja cinco, y no esconde uno solo', () => {
    expect(ids(9)).toEqual(['t1', 't2', 't3', 't4', 't5'])
    expect(ids(6)).toHaveLength(6)
  })
  it('conserva el que está en uso aunque caiga más abajo', () => {
    expect(ids(9, ['t8', null])).toEqual(['t1', 't2', 't3', 't4', 't5', 't8'])
    expect(ids(9, ['t2'])).toHaveLength(5)
  })
})
