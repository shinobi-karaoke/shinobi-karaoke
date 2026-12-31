import { describe, expect, it } from 'vitest'
import { calcularCalidad, calidadVigente, huellaCalidad, type EscuchasCalidad } from './calidad'
import type { ElementoLetra, Letra } from './letra'

const VOCES = ['luna', 'papel', 'viento', 'norte', 'casa', 'fuego', 'agua', 'tierra']
const DUR = 200_000
/** 30 líneas de 4 palabras, una cada 5 s, sincronizadas. */
function letra(): Letra {
  const lineas = Array.from({ length: 30 }, (_, i): ElementoLetra => {
    const palabras = Array.from({ length: 4 }, (_, k) => ({
      texto: `${VOCES[(i + k) % 8]}${i}`,
      inicio_ms: i * 5000 + k * 500,
      fin_ms: i * 5000 + k * 500 + 400
    }))
    return {
      id: `l${i}`,
      tipo: 'linea',
      texto: palabras.map((p) => p.texto).join(' '),
      inicio_ms: i * 5000,
      fin_ms: i * 5000 + 1900,
      palabras,
      origen_palabras: 'auto'
    }
  })
  return { origen: 'manual', lrclib_id: null, offset_ms: 0, lineas }
}
const escuchas = (l: Letra, conf = 0.8): EscuchasCalidad => ({
  duracionMs: DUR,
  alineadas: l.lineas.map((x) => ({
    id: x.id,
    inicio_ms: x.inicio_ms,
    fin_ms: x.fin_ms,
    confianza: conf,
    palabras: x.palabras!.map((p) => ({ ...p, confianza: conf }))
  })),
  // El transcriptor adelanta 1 s el inicio de la primera palabra de cada verso; el final, no.
  oidas: l.lineas.flatMap((x) =>
    x.palabras!.map((p, k) => ({
      texto: p.texto,
      inicio_ms: Math.max(0, p.inicio_ms - (k === 0 ? 1000 : 0)),
      fin_ms: p.fin_ms + 60,
      seguridad: 0.9
    }))
  )
})
const mover = (l: Letra, cuales: (i: number) => boolean, ms: number): Letra => ({
  ...l,
  lineas: l.lineas.map((x, i) =>
    cuales(i)
      ? {
          ...x,
          inicio_ms: x.inicio_ms! + ms,
          fin_ms: x.fin_ms! + ms,
          palabras: x.palabras!.map((p) => ({
            ...p,
            inicio_ms: p.inicio_ms + ms,
            fin_ms: p.fin_ms + ms
          }))
        }
      : x
  )
})

describe('nota de calidad', () => {
  const l = letra()
  const oido = escuchas(l)

  it('buena si coinciden, con y sin segunda escucha', () => {
    expect(calcularCalidad(l, oido)).toMatchObject({
      nota: 'buena',
      tramos: [],
      segunda_escucha: true
    })
    expect(calcularCalidad(l, { ...oido, oidas: null })).toMatchObject({
      nota: 'buena',
      segunda_escucha: false
    })
  })

  it('baja según cuántas líneas están lejos y dice dónde', () => {
    const pocas = calcularCalidad(
      mover(l, (i) => i === 4 || i === 9 || i === 14, 1500),
      oido
    )!
    expect(pocas.nota).toBe('repasar')
    expect(pocas.tramos.map((t) => t.desde_ms)).toEqual([21_500, 46_500, 71_500])
    expect(
      calcularCalidad(
        mover(l, (i) => i % 3 === 0, 1500),
        oido
      )!.nota
    ).toBe('revisar')
    // Sin segunda escucha también se ve: la sincronía las pondría en otro sitio.
    expect(
      calcularCalidad(
        mover(l, (i) => i % 3 === 0, 1500),
        { ...oido, oidas: null }
      )!.nota
    ).toBe('revisar')
  })

  it('no castiga los coros, las voces a la vez ni lo dado por bueno', () => {
    const lejos = mover(l, (i) => i % 3 === 0, 1500)
    const con = (f: (x: ElementoLetra) => ElementoLetra): Letra => ({
      ...lejos,
      lineas: lejos.lineas.map((x, i) => (i % 3 === 0 ? f(x) : x))
    })
    expect(
      calcularCalidad(
        con((x) => ({ ...x, parte: 'coro' })),
        oido
      )!.nota
    ).toBe('buena')
    const buena = con((x) => ({
      ...x,
      revisada: { inicio_ms: x.inicio_ms!, fin_ms: x.fin_ms!, texto: x.texto }
    }))
    expect(calcularCalidad(buena, oido)!.tramos).toEqual([])
    // Dúo: cada tercera línea dura hasta pisar la siguiente, de otro cantante.
    const duo: Letra = {
      ...con((x) => ({ ...x, parte: 'c2', fin_ms: x.inicio_ms! + 4000 })),
      partes: {
        cantantes: [
          { id: 'c1', nombre: null },
          { id: 'c2', nombre: null }
        ]
      }
    }
    expect(calcularCalidad(duo, oido)!.nota).toBe('buena')
  })

  it('voz sin letra que parece letra quita la buena nota; un «oh» no', () => {
    const extra = (textos: string[]) =>
      textos.map((texto, k) => ({
        texto,
        inicio_ms: 160_000 + k * 400,
        fin_ms: 160_300 + k * 400,
        seguridad: 0.9
      }))
    const sinLetra = [{ desde_ms: 160_000, hasta_ms: 163_000 }]
    const nota = (textos: string[]) =>
      calcularCalidad(l, { ...oido, oidas: [...oido.oidas!, ...extra(textos)], sinLetra })!.nota
    expect(nota(['pero', 'nadie', 'sabe', 'donde', 'vive'])).toBe('repasar')
    expect(nota(['ohh', 'ay', 'mmm', 'uoh', 'eeeh', 'la'])).toBe('buena')
  })

  it('una primera palabra estirada sobre un silencio se delata aunque la confianza sea alta', () => {
    // La línea 6 (30 s) pasa a empezar 3,5 s antes; los finales siguen bien.
    const con = (mas: object = {}): Letra => ({
      ...l,
      lineas: l.lineas.map((x, i) =>
        i === 6
          ? {
              ...x,
              inicio_ms: 26_950,
              palabras: x.palabras!.map((p, k) => (k === 0 ? { ...p, inicio_ms: 26_950 } : p)),
              ...mas
            }
          : x
      )
    })
    const tramo = { desde_ms: 26_950, hasta_ms: 31_900, motivo: 'inicio' }
    const alineadas = oido.alineadas.map((a, i) => (i === 6 ? { ...a, inicio_ms: 26_950 } : a))
    // Una sola falla no quita la buena nota, pero sale con su minuto.
    const r = calcularCalidad(con(), { ...oido, alineadas })
    expect(r).toMatchObject({ nota: 'buena', tramos: [tramo] })
    const solo = { ...oido, alineadas, oidas: null }
    expect(calcularCalidad(con(), solo)!.tramos).toEqual([])
    const lrc = new Map([['l6', 30_000]])
    expect(calcularCalidad(con(), { ...solo, iniciosLrc: lrc })!.tramos).toEqual([tramo])
    const silencios = [{ desde_ms: 27_000, hasta_ms: 29_900 }]
    expect(calcularCalidad(con(), { ...solo, silencios })!.tramos).toEqual([tramo])
    // Una nota larga de verdad, o puesta a mano, no se señala.
    const larga = new Map([['l6', 27_000]])
    expect(calcularCalidad(con(), { ...solo, silencios, iniciosLrc: larga })!.tramos).toEqual([])
    const mano = con({ origen_inicio: 'manual' })
    expect(calcularCalidad(mano, { ...solo, silencios })!.tramos).toEqual([])
  })

  it('una palabra oída distinta se propone para comprobar y cuenta poco', () => {
    const oir = (cuales: number[], seguridad = 0.95) =>
      oido.oidas!.map((o, i) => (cuales.includes(i) ? { ...o, texto: 'montaña', seguridad } : o))
    const r = calcularCalidad(l, { ...oido, oidas: oir([5, 41, 82]) })!
    expect(r).toMatchObject({ nota: 'buena', tramos: [] })
    expect(r.palabras).toEqual([
      { ms: 5500, escrita: l.lineas[1]!.palabras![1]!.texto, oida: 'montaña' },
      expect.objectContaining({ oida: 'montaña' }),
      expect.objectContaining({ oida: 'montaña' })
    ])
    expect(calcularCalidad(l, { ...oido, oidas: oir([5], 0.7) })).not.toHaveProperty('palabras')
    // Muchas, y otra letra que las confirma: pesan más.
    const muchas = [2, 6, 10, 14, 18, 22]
    const otras = [
      oir(muchas)
        .map((o) => o.texto)
        .join(' ')
    ]
    expect(calcularCalidad(l, { ...oido, oidas: oir(muchas) })!.nota).toBe('buena')
    expect(calcularCalidad(l, { ...oido, oidas: oir(muchas), otras })!.nota).toBe('repasar')
  })

  it('caduca con el texto, los tiempos y lo que canta el coro, no con el cantante', () => {
    const c = { ...calcularCalidad(l, oido)!, fecha: '2026-12-31T00:00:00.000Z' }
    expect(calidadVigente(c, l)).toMatchObject({ nota: 'buena', revisarMs: 0 })
    const con = (mas: Partial<ElementoLetra>): Letra => ({
      ...l,
      lineas: l.lineas.map((x, i) => (i === 3 ? { ...x, ...mas } : x))
    })
    for (const cambio of [{ texto: 'otra' }, { fin_ms: 16_000 }, { palabras_coro: [[1, 2]] }])
      expect(calidadVigente(c, con(cambio as never))).toBeNull()
    expect(calidadVigente(c, { ...l, offset_ms: 10 })).toBeNull()
    expect(huellaCalidad(con({ parte: 'c2' }))).toBe(c.huella)
    expect(calidadVigente(undefined, l)).toBeNull()
  })
})
