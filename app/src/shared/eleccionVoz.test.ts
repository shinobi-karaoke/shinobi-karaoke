import { describe, expect, it } from 'vitest'
import {
  encajaAlineada,
  encajeAlineado,
  inventadas,
  marcarCoros,
  palabrasDe,
  parecidoConLoOido,
  partirVersosLargos
} from './eleccionVoz'
import type { ElementoLetra } from './letra'
import type { LineaAlineada } from './sincronia'

const linea = (id: string, texto: string): ElementoLetra => ({
  id,
  tipo: 'linea',
  texto,
  inicio_ms: null,
  fin_ms: null,
  palabras: null
})
/** Palabras de 200 ms seguidas, con una pausa de `pausa` ms delante de la palabra `en`. */
const alineada = (
  id: string,
  texto: string,
  en = -1,
  pausa = 0,
  confianza = 0.8
): LineaAlineada => {
  let t = 1000
  const palabras = texto.split(' ').map((_, i) => {
    if (i === en) t += pausa
    t += 200
    return { inicio_ms: t - 200, fin_ms: t, confianza }
  })
  return { id, inicio_ms: 1000, fin_ms: t + 300, confianza, palabras }
}

describe('parecido con lo oído', () => {
  it('no cuenta tildes, mayúsculas ni signos, y conserva la ñ', () => {
    expect(palabrasDe('¡Mañana, SOÑÉ con él!')).toStrictEqual(['mañana', 'soñe', 'con', 'el'])
  })

  it('la misma letra da 1; una palabra cambiada de cuatro, 0,75; otra letra, 0', () => {
    const a = palabrasDe('la luna canta sola')
    expect(parecidoConLoOido(a, palabrasDe('La luna canta sola.'))).toBe(1)
    expect(parecidoConLoOido(a, palabrasDe('la luna baila sola'))).toBe(0.75)
    expect(parecidoConLoOido(a, palabrasDe('ventana abierta hacia nada'))).toBe(0)
    expect(parecidoConLoOido([], a)).toBe(0)
  })
})

describe('encaje al alinear', () => {
  const con = (confianza: number, ini: number, fin: number): LineaAlineada => ({
    id: String(ini),
    inicio_ms: ini,
    fin_ms: fin,
    confianza,
    palabras: []
  })
  it('mide la confianza, las líneas perdidas y la voz cubierta', () => {
    const e = encajeAlineado([con(0.6, 0, 1000), con(0.1, 1000, 2000)], [[0, 4000]])
    expect(e).toStrictEqual({ confianza: 0.35, perdidas: 0.5, cubre: 0.5 })
    expect(encajaAlineada(e)).toBe(false)
    expect(encajaAlineada(encajeAlineado([con(0.5, 0, 1000)], []))).toBe(true)
  })
  it('lo inventado es lo que no aparece en la voz', () => {
    expect([...inventadas([con(0.05, 0, 1), con(0.4, 2, 3)], new Map())]).toStrictEqual(['0'])
  })
  it.each([
    ['¡Gracias por ver el vídeo!', 0.4, true],
    ['¡Suscríbete al canal!', 0.42, true],
    ['Gracias', 0.33, true],
    ['Gracias', 0.7, false],
    ['Gracias por todo lo inventado', 0.24, false],
    ['Subtítulos por la comunidad inventada', 0.2, true]
  ])('muletilla «%s» con confianza %d: descartada = %s', (texto, confianza, fuera) => {
    const l = con(confianza, 0, 1)
    expect(inventadas([l], new Map([[l.id, texto]])).has(l.id)).toBe(fuera)
  })
})

it('marca como coro las líneas enteras entre paréntesis, salvo si lo están todas', () => {
  const l = [linea('a', 'Canto yo'), linea('b', '(cantan todos)'), linea('c', 'Sigo (eh)')]
  expect(marcarCoros(l).map((x) => x.parte)).toStrictEqual([undefined, 'coro', undefined])
  expect(marcarCoros([l[1]!])[0]!.parte).toBeUndefined()
})

describe('versos largos', () => {
  const largo = 'esta noche inventada camina despacio por la calle vacía del puerto'
  const ids = () => {
    let n = 0
    return () => `n${String(++n)}`
  }
  it('se parten por la pausa más larga y cada mitad conserva sus tiempos', () => {
    const r = partirVersosLargos([linea('a', largo)], [alineada('a', largo, 5, 1500)], ids())
    expect(r.lineas.map((l) => l.texto)).toStrictEqual([
      'esta noche inventada camina despacio',
      'Por la calle vacía del puerto'
    ])
    const [uno, dos] = r.alineadas
    expect(uno).toMatchObject({ id: 'a', inicio_ms: 1000, fin_ms: 2000 })
    expect(dos).toMatchObject({ id: 'n1', inicio_ms: 3500 })
    expect(dos!.palabras).toHaveLength(6)
    expect(r.origen.get('n1')).toBe('a')
  })
  it('un coro partido sigue entre paréntesis y siendo coro', () => {
    const t = `(${largo})`
    const r = partirVersosLargos(
      [{ ...linea('a', t), parte: 'coro' }],
      [alineada('a', t, 5, 1500)],
      ids()
    )
    expect(r.lineas.map((l) => [l.texto, l.parte])).toStrictEqual([
      ['(esta noche inventada camina despacio)', 'coro'],
      ['(Por la calle vacía del puerto)', 'coro']
    ])
  })
  it('no toca uno corto, uno de pocas palabras ni uno sin alinear', () => {
    const corto = linea('a', 'un verso corto')
    const pocas = linea('b', 'extraordinariamente incomprensiblemente electroencefalografista')
    const sin = linea('c', largo)
    const r = partirVersosLargos(
      [corto, pocas, sin],
      [alineada('a', corto.texto), alineada('b', pocas.texto)]
    )
    expect(r.lineas).toStrictEqual([corto, pocas, sin])
    expect(r.origen.size).toBe(0)
  })
})
