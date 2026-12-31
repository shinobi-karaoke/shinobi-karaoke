import { describe, expect, it } from 'vitest'
import { estiloSchema } from '@shared/estilo'
import { luminancia } from '../../karaoke/contraste'
import {
  barridoPara,
  contrasteDe,
  encuadreTranquilo,
  estiloDePortada,
  oscurecerPara,
  parejasDe,
  RATIO_MINIMO,
  tintar,
  type Tintas
} from './temaPortada'

const liso = (...c: [number, number, number][]): number[] =>
  Array.from({ length: 200 }, (_, i) => [...c[i % c.length]!, 255]).flat()

describe('colores', () => {
  const portadas: [string, number[]][] = [
    ['roja y azul', liso([208, 32, 48], [32, 64, 192])],
    ['amarilla', liso([250, 230, 40])],
    ['blanca', liso([255, 255, 255])],
    ['negra', liso([0, 0, 0])],
    ['verde claro', liso([150, 255, 170])],
    ['muchos tonos', liso([200, 40, 90], [40, 200, 90], [240, 160, 20], [90, 60, 220])]
  ]
  it.each(portadas)('portada %s: la letra y el barrido propuestos se leen (AA)', (_n, rgba) => {
    const parejas = parejasDe(rgba)
    expect(parejas.length).toBeGreaterThanOrEqual(1)
    expect(parejas.length).toBeLessThanOrEqual(4)
    for (const t of parejas) {
      expect(luminancia(t.sombra)).toBeLessThan(luminancia(t.luz))
      const o = oscurecerPara(t)
      expect(contrasteDe('#FFFFFF', t, o)).toBeGreaterThanOrEqual(7)
      expect(contrasteDe(barridoPara(t, o), t, o)).toBeGreaterThanOrEqual(RATIO_MINIMO)
    }
  })

  it('también se lee con la luz más clara que se pueda elegir', () => {
    const t: Tintas = { sombra: '#000000', luz: '#FFFFFF' }
    const o = oscurecerPara(t)
    expect(contrasteDe('#FFFFFF', t, o)).toBeGreaterThanOrEqual(7)
    expect(contrasteDe(barridoPara(t, o), t, o)).toBeGreaterThanOrEqual(RATIO_MINIMO)
  })
})

it('tiñe entre la sombra y la luz, y nunca pasa de la luz', () => {
  const datos = new Uint8ClampedArray(liso([0, 0, 0], [255, 255, 255]))
  tintar(datos, 20, 10, { sombra: '#100000', luz: '#8040C0' })
  const canal = (k: number) => Array.from(datos).filter((_, i) => i % 4 === k)
  expect(Math.min(...canal(0))).toBe(16)
  expect(Math.max(...canal(0))).toBeGreaterThan(110)
  expect(Math.max(...canal(0))).toBeLessThanOrEqual(128)
  expect(Math.max(...canal(2))).toBeLessThanOrEqual(192)
})

describe('encuadre', () => {
  /** Portada de 90 × 90 con renglones de «texto» entre dos alturas. */
  const conTexto = (desde: number, hasta: number): number[] =>
    Array.from({ length: 8100 }, (_, i) => {
      const y = Math.floor(i / 90)
      return y >= desde && y < hasta && (i + y) % 3 === 0 ? 255 : 40
    })
  it('aparta la letra del texto de la portada', () => {
    expect(encuadreTranquilo(conTexto(0, 35), 90, 90).y).toBeGreaterThan(0.5)
    expect(encuadreTranquilo(conTexto(55, 90), 90, 90).y).toBeLessThan(0.5)
  })
  it('sin nada que esquivar, se queda en el centro', () => {
    expect(encuadreTranquilo(conTexto(0, 0), 90, 90)).toStrictEqual({ x: 0.5, y: 0.5, zoom: 1 })
  })
})

it('el estilo es válido y conserva la fuente y la pantalla de la canción', () => {
  const t = { sombra: '#0D1B2A', luz: '#3F5FA8' }
  const e = estiloDePortada(null, { id: 'a'.repeat(64) }, t, 0.4, '#FFD400')
  expect(estiloSchema.parse(e)).toMatchObject({
    fondo: { tipo: 'solido', color: '#0D1B2A' },
    fondo_medio: { tipo: 'imagen', oscurecer: 0.4 },
    letra: { color: '#FFFFFF', color_resaltado: '#FFD400' }
  })
  const base = { ...e, oscurecer: 0.7, letra: { ...e.letra, contorno: 'fino' as const } }
  const otro = estiloDePortada(base, { id: 'b'.repeat(64) }, t, 0.3, '#7CFF6B')
  expect(otro.letra.contorno).toBe('fino')
  expect(otro.oscurecer).toBeUndefined()
})
