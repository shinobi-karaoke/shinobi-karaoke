import { describe, expect, it } from 'vitest'
import { aplicarHallazgos, buscarHallazgos } from './limpiezaLetra'

const limpiar = (t: string): string => aplicarHallazgos(t, buscarHallazgos(t))
const tipos = (t: string) => buscarHallazgos(t).map((h) => [h.renglon, h.tipo, h.veces])

describe('limpieza de una letra pegada (propuesta 029)', () => {
  it('quita secciones y créditos y repite versos y estrofas', () => {
    const texto = [
      'Letra de Luna de papel',
      '',
      '[Verso 1]',
      'Luna de papel',
      'brilla en mi ventana (x2)',
      '',
      'Coro:',
      'Vuela, vuela',
      'hasta el sol',
      '(bis)',
      '',
      'Compositores: Persona Inventada',
      'https://ejemplo.test/luna'
    ].join('\r\n')
    expect(limpiar(texto)).toBe(
      [
        'Luna de papel',
        'brilla en mi ventana',
        'brilla en mi ventana',
        '',
        'Vuela, vuela',
        'hasta el sol',
        '',
        'Vuela, vuela',
        'hasta el sol'
      ].join('\n')
    )
  })

  it('no señala versos que solo se parecen', () => {
    for (const verso of [
      'Coro de ángeles que cantan',
      'Solo',
      'El puente',
      'Final',
      '(solo tú y yo)',
      'Música, maestro',
      'Y la letra de mi canción',
      'Verso a verso te escribí',
      'Dame 2',
      'x2'
    ])
      expect(tipos(verso), verso).toEqual([])
    // «Letra de…» solo cuenta en el primer renglón.
    expect(tipos('Hola\nLetra de mi vida')).toEqual([])
  })

  it('reconoce las formas habituales', () => {
    expect(
      tipos('Uno\n[Estribillo x2]\nCHORUS\nPuente:\nVerso II\n(Coro)').map((t) => t[1])
    ).toEqual(Array(5).fill('seccion'))
    expect(tipos('Uno\n(3x)')).toEqual([[1, 'repetirEstrofa', 3]])
    expect(tipos('Uno [×2]')).toEqual([[0, 'repetirVerso', 2]])
    expect(tipos('Uno (x9)')).toEqual([])
  })

  it('solo aplica lo elegido, y al repetir no copia el nombre de la sección que se dejó', () => {
    const texto = '[Coro]\nVuela\n(x2)'
    const [, repetir] = buscarHallazgos(texto)
    expect(aplicarHallazgos(texto, [repetir!])).toBe('[Coro]\nVuela\n\nVuela')
    expect(aplicarHallazgos(texto, [])).toBe(texto)
  })

  it('una letra ya limpia no cambia al volver a mirarla', () => {
    const limpia = limpiar('[Coro]\nVuela (x3)\n(bis)')
    expect(buscarHallazgos(limpia)).toEqual([])
    expect(limpia.split('\n').filter(Boolean)).toHaveLength(6)
  })
})
