import { describe, expect, it } from 'vitest'
import { estiloPredeterminado, estiloSchema, fondoVisible, oscurecerDe } from './estilo'

describe('oscurecer el color de fondo', () => {
  it('viene activado con letra clara y apagado con letra oscura', () => {
    const e = estiloPredeterminado()
    expect(oscurecerDe(e)).toBe(0.4)
    expect(oscurecerDe({ ...e, letra: { ...e.letra, color: '#101010' } })).toBe(0)
  })

  it('oscurece el color y todas las paradas, y 0 los deja como están', () => {
    const e = estiloPredeterminado()
    expect(fondoVisible({ ...e, fondo: { tipo: 'solido', color: '#FF8000' } })).toEqual({
      tipo: 'solido',
      color: '#994D00'
    })
    expect(fondoVisible({ ...e, oscurecer: 0 })).toBe(e.fondo)
  })

  it('un valor ilegible se ignora', () => {
    const { oscurecer } = estiloSchema.parse({ ...estiloPredeterminado(), oscurecer: 3 })
    expect(oscurecer).toBeUndefined()
  })
})
