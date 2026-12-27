import type { AjustePortada } from '@shared/portada'
import { coloresSugeridos, encajar, mover, ventanaDe } from './componer'

const base: AjustePortada = { formato: 'panoramica', x: 0.5, y: 0.5, zoom: 1, fondo: 'difuminado' }

describe('encuadre de la portada (ADR 0040)', () => {
  it('nunca deja huecos: cualquier forma, formato, esquina y acercamiento cubren la ventana', () => {
    for (const img of [
      { width: 1000, height: 1000 },
      { width: 1600, height: 300 },
      { width: 300, height: 1600 }
    ]) {
      for (const formato of ['cuadrada', 'panoramica'] as const) {
        const v = ventanaDe(formato, 960, 540)
        for (const [x, y, zoom] of [
          [0, 0, 1],
          [1, 1, 1],
          [0.3, 0.8, 4]
        ] as const) {
          const c = encajar(img, v, { x, y, zoom })
          expect(c.x).toBeLessThanOrEqual(v.x + 1e-6)
          expect(c.y).toBeLessThanOrEqual(v.y + 1e-6)
          expect(c.x + c.ancho).toBeGreaterThanOrEqual(v.x + v.ancho - 1e-6)
          expect(c.y + c.alto).toBeGreaterThanOrEqual(v.y + v.alto - 1e-6)
          // Sin deformar.
          expect(c.ancho / c.alto).toBeCloseTo(img.width / img.height)
        }
      }
    }
    expect(ventanaDe('cuadrada', 960, 540)).toEqual({ x: 210, y: 0, ancho: 540, alto: 540 })
  })

  it('arrastrar mueve la imagen con el puntero y se detiene en el borde', () => {
    const img = { width: 1600, height: 1600 }
    const v = ventanaDe('panoramica', 960, 540)
    const antes = encajar(img, v, base)
    const movida = encajar(img, v, mover(img, v, base, 50, -40))
    expect(movida.y - antes.y).toBeCloseTo(-40)
    // A lo ancho no sobra nada: no se mueve.
    expect(movida.x).toBeCloseTo(antes.x)
    expect(mover(img, v, base, 0, 9999).y).toBe(0)
  })

  it('sugiere cinco colores distintos, con los de la imagen primero', () => {
    const rgba = [
      ...Array(60).fill([200, 30, 40, 255]),
      ...Array(40).fill([20, 60, 180, 255])
    ].flat()
    const s = coloresSugeridos(rgba)
    expect(s).toHaveLength(5)
    expect(new Set(s.map((c) => c.color)).size).toBe(5)
    expect(s.slice(0, 2)).toEqual([
      { color: '#c81e28', origen: 'portada' },
      { color: '#143cb4', origen: 'portada' }
    ])
    expect(s.every((c) => /^#[0-9a-f]{6}$/.test(c.color))).toBe(true)
    // Una imagen de un solo color también da cinco.
    expect(coloresSugeridos([0, 0, 0, 255])).toHaveLength(5)
  })
})
