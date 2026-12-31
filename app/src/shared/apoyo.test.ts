import { describe, expect, it } from 'vitest'
import {
  apoyosSugeridos,
  conTexto,
  entreParentesis,
  marcarPalabrasDeCoro,
  normalizarApoyo,
  palabrasDeCoro,
  textoConApoyo,
  trasladarApoyo
} from './apoyo'
import { tiemposDeApoyo, tramosCoro } from './coros'
import { elementoLetraSchema, letraSchema, type ElementoLetra, type Letra } from './letra'
import { aplicarTextoEditado, aPeticionTiempos, exportarLrc, moverLinea } from './letras'
import { aplicarEdicionPrecisa, cargarBorrador, reaplicarTexto } from './letras/palabras'
import { normalizarReparto, tieneCoros, tieneReparto } from './reparto'
import { aplicarSincronia, lineasParaSincronizar } from './sincronia'

const linea = (id: string, texto: string, mas: Partial<ElementoLetra> = {}): ElementoLetra => ({
  id,
  tipo: 'linea',
  texto,
  inicio_ms: null,
  fin_ms: null,
  palabras: null,
  ...mas
})
const letra = (lineas: ElementoLetra[]): Letra => ({
  origen: 'manual',
  lrclib_id: null,
  offset_ms: 0,
  lineas
})
const ECO = linea('a', 'luna de papel (de papel)', {
  inicio_ms: 1000,
  fin_ms: 6000,
  palabras_coro: [[3, 5]]
})

describe('palabras de coro', () => {
  it('encuentra lo que va entre paréntesis, también varias palabras, y no uno sin cerrar', () => {
    expect(entreParentesis('luna (de papel) sola (eh)')).toEqual([
      [1, 3],
      [4, 5]
    ])
    expect(entreParentesis('luna (de papel')).toEqual([])
    expect(entreParentesis('sin nada')).toEqual([])
  })

  it('sugiere las de dentro de una línea, no las líneas enteras ni lo ya marcado', () => {
    const lineas = [
      linea('a', 'luna (eh)'),
      linea('b', '(toda entera)'),
      linea('c', 'sol (oh)', { palabras_coro: [[1, 2]] })
    ]
    expect([...apoyosSugeridos(lineas)]).toEqual([['a', [[1, 2]]]])
  })

  it('la forma canónica une, recorta y convierte la línea entera en coro', () => {
    const l = linea('a', 'uno dos tres')
    expect(marcarPalabrasDeCoro(l, [2, 1]).palabras_coro).toEqual([[1, 3]])
    expect(marcarPalabrasDeCoro(l, [0, 1, 2])).toEqual({ ...l, parte: 'coro' })
    expect(marcarPalabrasDeCoro(l, [])).toEqual(l)
    expect(marcarPalabrasDeCoro({ ...l, parte: 'coro' }, [2])).toEqual({
      ...l,
      palabras_coro: [[2, 3]]
    })
    expect(normalizarApoyo({ ...l, palabras_coro: [[7, 9]] })).toEqual(l)
  })

  it('lectura tolerante: un valor que no se entiende se ignora y no daña la canción', () => {
    for (const malo of ['x', [[1]], [], [[-1, 2]], 3]) {
      const r = letraSchema.safeParse(
        letra([{ ...linea('a', 'hola'), palabras_coro: malo } as never])
      )
      expect(r.success && r.data.lineas[0]).toEqual(linea('a', 'hola'))
    }
    expect(
      elementoLetraSchema.parse({ ...linea('a', 'x'), seccion: 'solo' }).seccion
    ).toBeUndefined()
  })

  it('no es reparto: ni zonas ni carriles, pero sí coros', () => {
    const l = letra([ECO])
    expect(tieneReparto(l)).toBe(false)
    expect(tieneCoros(l)).toBe(true)
    expect(normalizarReparto(l).lineas[0]!.palabras_coro).toEqual([[3, 5]])
  })
})

describe('las marcas siguen a sus palabras', () => {
  it('al corregir, añadir y quitar palabras', () => {
    const t = (antes: string, despues: string) => trasladarApoyo([[3, 5]], antes, despues)
    expect(t('luna de papel (de papel)', 'Luna de Papel (de papel!)')).toEqual([[3, 5]])
    expect(t('luna de papel (de papel)', 'mi luna de papel (de papel)')).toEqual([[4, 6]])
    expect(t('luna de papel (de papel)', 'luna de papel (de blanco papel)')).toEqual([[3, 6]])
    expect(t('luna de papel (de papel)', 'luna de papel')).toBeUndefined()
  })

  it('en el editor preciso', () => {
    const l = letra([ECO])
    const { borrador } = cargarBorrador(l, 'a', 60_000)
    const r = reaplicarTexto(borrador, 'mi luna de papel (de papel)').borrador
    expect(aplicarEdicionPrecisa(l, 'a', r, 60_000).lineas[0]!.palabras_coro).toEqual([[4, 6]])
  })

  it('en la vista Letra, donde la línea corregida es nueva', () => {
    const l = letra([
      linea('x', 'primera'),
      { ...ECO, seccion: 'estribillo' },
      linea('y', 'última')
    ])
    const r = aplicarTextoEditado(l, 'primera\nmi luna de papel (de papel)\núltima')
    expect(r.lineas[1]).toMatchObject({ palabras_coro: [[4, 6]], seccion: 'estribillo' })
    const conOtra = aplicarTextoEditado(l, 'primera\notra cosa\nluna de cartón (de papel)\núltima')
    expect(conOtra.lineas[1]!.palabras_coro).toBeUndefined()
    expect(conOtra.lineas[2]!.palabras_coro).toEqual([[3, 5]])
  })

  it('al mover la línea va con el texto; la parte de la canción se queda en su sitio', () => {
    const l = letra([
      { ...ECO, seccion: 'estrofa' },
      linea('b', 'otra', { inicio_ms: 7000, fin_ms: 8000, seccion: 'estribillo' })
    ])
    const r = moverLinea(l, 'a', 1, 60_000).letra!
    expect(r.lineas.map((x) => [x.id, x.palabras_coro, x.seccion])).toEqual([
      ['b', undefined, 'estrofa'],
      ['a', [[3, 5]], 'estribillo']
    ])
    const sinTiempos = letra([linea('p', 'uno', { seccion: 'intro' }), linea('q', 'dos')])
    expect(moverLinea(sinTiempos, 'p', 1, 1000).letra!.lineas.map((x) => x.seccion)).toEqual([
      'intro',
      undefined
    ])
  })

  it('viajan al guardar y no se quitan al cambiar el texto', () => {
    expect(aPeticionTiempos('c', letra([ECO])).tiempos[0]!.palabras_coro).toEqual([[3, 5]])
    expect(conTexto(ECO, 'nada que ver').palabras_coro).toBeUndefined()
  })
})

describe('sonido, video y .lrc', () => {
  it('la voz suena en sus palabras: con tiempos, los suyos; sin ellos, por su largo', () => {
    const [t] = tiemposDeApoyo(ECO, 6000)
    // «luna de papel » son 14 de 24 caracteres.
    expect(t!.desdeMs).toBeGreaterThan(3500)
    expect(t!.hastaMs).toBe(6000)
    const palabras = ['luna', 'de', 'papel', '(de', 'papel)'].map((texto, i) => ({
      texto,
      inicio_ms: 1000 + i * 1000,
      fin_ms: 1900 + i * 1000
    }))
    const conTiempos = { ...ECO, palabras, origen_palabras: 'auto' as const }
    expect(tiemposDeApoyo(conTiempos, 6000)).toEqual([{ desdeMs: 4000, hastaMs: 5900 }])
    expect(tramosCoro(letra([conTiempos]), 60_000)).toEqual([{ desdeMs: 3850, hastaMs: 6200 }])
  })

  it('pone los paréntesis que falten, en pantalla y en el .lrc, sin tocar el texto', () => {
    const l = linea('a', 'luna eh oh', { inicio_ms: 0, palabras_coro: [[1, 3]] })
    expect(textoConApoyo(l)).toBe('luna (eh oh)')
    expect(textoConApoyo(ECO)).toBe(ECO.texto)
    expect(exportarLrc(letra([l]), { titulo: 't', artista: 'a', duracionMs: 5000 })).toContain(
      'luna (eh oh)'
    )
  })
})

describe('sincronizar con palabras de coro', () => {
  it('se piden como coro y una que no se pudo colocar ocupa el hueco sin mover a las demás', () => {
    const l = letra([ECO])
    expect(lineasParaSincronizar(l)[0]).toMatchObject({ id: 'a', coro: [3, 4] })
    const p = (a: number, b: number) => ({ inicio_ms: a, fin_ms: b, confianza: 0.9 })
    const r = aplicarSincronia(
      { ...l, lineas: [{ ...ECO, fin_ms: null }] },
      [
        {
          id: 'a',
          inicio_ms: 2000,
          fin_ms: 3500,
          confianza: 0.9,
          palabras: [p(2000, 2500), p(2500, 2700), p(2700, 3500), null, null]
        }
      ],
      { duracionMs: 60_000 }
    )
    const nueva = r.letra.lineas[0]!
    expect(nueva.palabras!.map((x) => x.inicio_ms)).toEqual([2000, 2500, 2700, 3500, 3800])
    expect(nueva.fin_ms).toBe(4100)
    expect([...palabrasDeCoro(nueva)]).toEqual([3, 4])
  })
})
