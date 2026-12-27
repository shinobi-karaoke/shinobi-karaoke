import { describe, expect, it } from 'vitest'
import { resumirHistorial } from './historial'

describe('resumirHistorial', () => {
  it('una línea por canción, con su última vez y las veces', () => {
    const e = (cancion: string, dia: number, canta?: string) => ({
      cancion,
      fecha: `2026-12-0${dia}T20:00:00.000Z`,
      ...(canta ? { canta } : {})
    })
    expect(resumirHistorial([e('a', 1, 'Ana'), e('b', 2), e('a', 3, 'Luis'), e('c', 4)])).toEqual([
      { cancion: 'c', veces: 1, fecha: '2026-12-04T20:00:00.000Z' },
      { cancion: 'a', veces: 2, fecha: '2026-12-03T20:00:00.000Z', canta: 'Luis' },
      { cancion: 'b', veces: 1, fecha: '2026-12-02T20:00:00.000Z' }
    ])
  })
})
