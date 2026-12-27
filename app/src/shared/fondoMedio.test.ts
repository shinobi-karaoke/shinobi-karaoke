import { describe, expect, it } from 'vitest'
import { estiloSchema010 } from './__fixtures__/estilo-0.1.0'
import { ESTILO_PREDETERMINADO, estiloSchema, instanteDeFondo, type FondoMedio } from './estilo'

const video: FondoMedio = {
  id: 'a'.repeat(64),
  tipo: 'video',
  ajuste: 'llenar',
  x: 0.5,
  y: 0.5,
  zoom: 1,
  oscurecer: 0.4,
  fps: 30,
  duracion_ms: 2000
}

describe('fondo_medio (ADR 0036)', () => {
  it('se conserva al leer y escribir, y sin él el estilo queda igual', () => {
    const estilo = { ...ESTILO_PREDETERMINADO, fondo_medio: video }
    expect(estiloSchema.parse(estilo).fondo_medio).toEqual(video)
    expect(estiloSchema.parse(ESTILO_PREDETERMINADO)).toEqual(ESTILO_PREDETERMINADO)
  })

  it('uno no válido se ignora y queda el color o degradado', () => {
    for (const malo of [{ ...video, id: '../x' }, { ...video, fps: undefined }, 'hola']) {
      const leido = estiloSchema.parse({ ...ESTILO_PREDETERMINADO, fondo_medio: malo })
      expect(leido.fondo_medio).toBeUndefined()
      expect(leido.fondo).toEqual(ESTILO_PREDETERMINADO.fondo)
    }
  })

  it('una versión anterior lee el estilo sin darlo por dañado', () => {
    const r = estiloSchema010.safeParse({ ...ESTILO_PREDETERMINADO, fondo_medio: video })
    expect(r.success).toBe(true)
  })
})

describe('instanteDeFondo', () => {
  const medio = { fps: 30, duracion_ms: 2000 }
  it('apunta al centro del fotograma y se repite', () => {
    expect(instanteDeFondo(medio, 0)).toBeCloseTo(0.5 / 30)
    expect(instanteDeFondo(medio, 1000)).toBeCloseTo(30.5 / 30)
    expect(instanteDeFondo(medio, 2000)).toBeCloseTo(0.5 / 30)
    expect(instanteDeFondo(medio, -50)).toBeCloseTo(0.5 / 30)
  })
  it('exportando a 30 FPS recorre los fotogramas uno a uno', () => {
    const vistos = Array.from({ length: 90 }, (_, n) =>
      Math.floor(instanteDeFondo(medio, (n * 1000) / 30) * 30)
    )
    expect(vistos).toEqual(Array.from({ length: 90 }, (_, n) => n % 60))
  })
})
