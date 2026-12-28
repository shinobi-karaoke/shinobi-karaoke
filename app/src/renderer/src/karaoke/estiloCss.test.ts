import { fondoCss, fondoCssEn, variablesEstilo } from './estiloCss'
import {
  ESTILO_PREDETERMINADO,
  estiloPredeterminado,
  estiloSchema,
  type Estilo
} from '@shared/estilo'

describe('fondoCss', () => {
  it('devuelve el color de un fondo sólido', () => {
    expect(fondoCss({ tipo: 'solido', color: '#112233' })).toBe('#112233')
  })

  it('genera un linear-gradient con ángulo y paradas', () => {
    expect(fondoCss(ESTILO_PREDETERMINADO.fondo)).toBe(
      'linear-gradient(135deg, #1B1033 0%, #5A1E6E 100%)'
    )
  })

  it('genera radial y cónico con cierre, y el movimiento cambia el ángulo', () => {
    const d = {
      ...ESTILO_PREDETERMINADO.fondo,
      centro: { x: 0.2, y: 0.8 }
    } as Extract<Estilo['fondo'], { tipo: 'degradado' }>
    expect(fondoCss({ ...d, forma: 'radial' })).toBe(
      'radial-gradient(circle farthest-corner at 20% 80%, #1B1033 0%, #5A1E6E 100%)'
    )
    expect(fondoCss({ ...d, forma: 'conico' })).toBe(
      'conic-gradient(from 135deg at 20% 80%, #1B1033 0%, #5A1E6E 100%, #1B1033 100%)'
    )
    const m = { ...d, movimiento: { periodo_s: 10, sentido: 'horario' as const } }
    expect(fondoCssEn(m, 2500)).toBe('linear-gradient(225deg, #1B1033 0%, #5A1E6E 100%)')
    expect(fondoCssEn(m, 2500, { estatico: true })).toBe(fondoCss(m))
  })
})

it('deriva variables CSS y peso desde el estilo y el registro', () => {
  const estilo = structuredClone(ESTILO_PREDETERMINADO)
  estilo.letra.fuente.familia = 'Nunito'
  expect(variablesEstilo(estilo)).toEqual({
    '--k-color': '#FFFFFF',
    '--k-resaltado': '#FFD400',
    '--k-color-gris': '#FFFFFF',
    '--k-fuente': '"Nunito"',
    '--k-peso': '800',
    '--k-fondo': 'linear-gradient(135deg, #100A1F 0%, #361242 100%)'
  })
})

describe('contorno y fondo de lectura (propuesta 033)', () => {
  it('sin ellos no hay variables nuevas; el contorno contrasta con la letra', () => {
    const estilo = estiloPredeterminado()
    expect(Object.keys(variablesEstilo(estilo))).not.toContain('--k-contorno')
    estilo.letra.contorno = 'fino'
    estilo.letra.lectura = 0.4
    expect(variablesEstilo(estilo)).toMatchObject({
      '--k-contorno-color': '#000000',
      '--k-lectura': 'rgb(0 0 0 / 40%)'
    })
    estilo.letra.color = '#111111'
    expect(variablesEstilo(estilo)['--k-contorno-color']).toBe('#FFFFFF')
  })

  it('un valor que no se entiende se lee como ausente', () => {
    const e = estiloPredeterminado()
    const leido = estiloSchema.parse({ ...e, letra: { ...e.letra, contorno: 'raro', lectura: 9 } })
    expect(leido.letra.contorno).toBeUndefined()
    expect(leido.letra.lectura).toBeUndefined()
  })
})
