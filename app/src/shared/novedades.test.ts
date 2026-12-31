import { describe, expect, it } from 'vitest'
import { enlaceSchema } from './ipc'
import { enlaceCambios, NOVEDADES, tocaMostrarNovedades } from './novedades'

describe('novedades', () => {
  it('caben en una pantalla y sus enlaces están permitidos', () => {
    expect(NOVEDADES.puntos.length).toBeLessThanOrEqual(4)
    for (const v of [null, '1.2.3'])
      expect(enlaceSchema.safeParse(enlaceCambios(v)).success).toBe(true)
  })
  it('salen una vez por versión, solo con la app ya instalada y con el número puesto', () => {
    expect(tocaMostrarNovedades('1.2.3', null, true)).toBe(true)
    expect(tocaMostrarNovedades('1.2.3', '1.2.2', true)).toBe(true)
    expect(tocaMostrarNovedades('1.2.3', '1.2.3', true)).toBe(false)
    expect(tocaMostrarNovedades('1.2.3', null, false)).toBe(false)
    expect(tocaMostrarNovedades(null, null, true)).toBe(false)
  })
})
