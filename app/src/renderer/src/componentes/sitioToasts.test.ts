import { describe, expect, it } from 'vitest'
import { sitioLibre } from './sitioToasts'

const ventana = { left: 0, top: 0, right: 1280, bottom: 600 }
const boton = (left: number, top: number) => ({ left, top, right: left + 160, bottom: top + 36 })

describe('sitioLibre', () => {
  it('se queda abajo a la derecha si no tapa nada', () => {
    expect(sitioLibre(360, 80, ventana, [boton(100, 100)])).toBe('abajo-derecha')
  })
  it('se aparta del botón que taparía', () => {
    expect(sitioLibre(360, 80, ventana, [boton(1000, 530)])).toBe('abajo-izquierda')
    expect(sitioLibre(360, 80, ventana, [boton(1000, 530), boton(40, 530)])).toBe('arriba-derecha')
  })
  it('si todas tapan algo, no salta de sitio', () => {
    const botones = [boton(1000, 530), boton(40, 530), boton(1000, 90)]
    expect(sitioLibre(360, 80, ventana, botones)).toBe('abajo-derecha')
  })
})
