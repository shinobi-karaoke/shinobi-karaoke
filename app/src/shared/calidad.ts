import { z } from 'zod'
import { palabrasDeCoro } from './apoyo'
import {
  finEfectivo,
  palabrasVisibles,
  tokenizarLinea,
  type ElementoLetra,
  type HuecoVoz,
  type Letra
} from './letra'
import { parteDe, variosCantantes } from './reparto'
import type { LineaAlineada, PalabraOida } from './sincronia'
import { solapadas } from './solapes'

/*
 * Nota de calidad (propuesta 072, ADR 0049): cuánto coinciden los tiempos de la letra con lo que se oye. Usa la
 * confianza de la sincronía y, si está instalada, una segunda escucha independiente (la de «Escribir la
 * letra»). Es una ayuda para saber por dónde empezar, no un juicio: los coros, las voces a la vez y lo que el
 * usuario dio por bueno no bajan la nota. Puro.
 */

export const NOTAS = ['buena', 'repasar', 'revisar'] as const
export type Nota = (typeof NOTAS)[number]

const ms = z.number().int().nonnegative()
export const palabrasDudosasSchema = z
  .array(z.object({ ms, escrita: z.string().max(1000), oida: z.string().max(1000) }))
  .max(100)
export const calidadSchema = z.object({
  nota: z.enum(NOTAS),
  /** Lo que conviene escuchar, en orden y en tiempo de audio. */
  tramos: z
    .array(
      z.object({
        desde_ms: ms,
        hasta_ms: ms,
        /** `inicio`: la línea parece empezar antes de que se cante. */
        motivo: z.literal('inicio').optional().catch(undefined)
      })
    )
    .max(500),
  /** Palabras que la segunda escucha oyó distintas. Suele equivocarse ella: es para comprobar, no un error. */
  palabras: palabrasDudosasSchema.optional().catch(undefined),
  /** Se comparó con la segunda escucha. */
  segunda_escucha: z.boolean().catch(false),
  /** Letra para la que vale (`huellaCalidad`): si cambia, la nota caduca. */
  huella: z.string().min(1),
  fecha: z.iso.datetime()
})
export type Calidad = z.infer<typeof calidadSchema>

/** Lo que ven la Biblioteca y el editor. */
export const calidadResumenSchema = z.object({
  nota: z.enum(NOTAS),
  revisarMs: z.number().nonnegative(),
  segundaEscucha: z.boolean()
})
export type CalidadResumen = z.infer<typeof calidadResumenSchema>

export const PARAMETROS_CALIDAD = {
  /**
   * Se comparan **finales** de palabra: el transcriptor adelanta alrededor de 1 s el inicio de la primera de
   * cada verso, y el final no.
   */
  cercaMs: 500,
  /** Mediana de una línea a partir de la cual las dos escuchas no están de acuerdo. */
  lineaLejosMs: 800,
  /** Por debajo, la sincronía no entendió la línea. */
  confianzaMinima: 0.2,
  /** Desde aquí la sincronía es de fiar para juzgar un inicio que ella no puso. */
  confianzaFiable: 0.4,
  /** Una palabra oída con menos seguridad no sirve para comparar. */
  seguridadMinima: 0.3,
  /** Parte de las líneas en duda y de las palabras cerca que admite cada nota. */
  buena: { dudosas: 0.04, cerca: 0.93 },
  repasar: { dudosas: 0.16, cerca: 0.85 },
  /**
   * Primera palabra estirada sobre un silencio: la confianza no lo ve, porque el final está bien. La delata otra
   * fuente que la empieza después o, sin ella, un silencio dentro de una palabra larguísima.
   */
  estirada: { duraMs: 1500, tardeMs: 700, solaMs: 3000, silencioMs: 1000, mismaMs: 500 },
  /** Palabra oída distinta: cuánto debe fiarse de ella y cuánto cuenta frente a una línea en duda. */
  distinta: { seguridad: 0.9, maximo: 3, peso: 0.1, pesoConOtra: 0.25 },
  /** Con menos palabras comunes la segunda escucha no decide la nota. */
  paresMinimos: 20,
  /** Voz sin letra que parece letra de verdad: palabras distintas, sin contar «oh» o «mmm». */
  palabrasQueFaltan: 5
} as const

/** Cambia con el texto, los tiempos y lo que canta el coro; no con el cantante ni el aspecto. */
export function huellaCalidad(letra: Pick<Letra, 'lineas' | 'offset_ms'>): string {
  let a = 0x811c9dc5
  let b = 0x1b873593
  const poner = (texto: string): void => {
    for (let i = 0; i < texto.length; i++) {
      const c = texto.charCodeAt(i)
      a = Math.imul(a ^ c, 0x01000193)
      b = Math.imul(b ^ c, 0x5bd1e995)
    }
    a = Math.imul(a ^ 0x1f, 0x01000193)
    b ^= b >>> 13
  }
  poner(String(letra.offset_ms))
  for (const l of letra.lineas) {
    if (l.tipo !== 'linea') continue
    poner(l.texto)
    poner(`${l.inicio_ms}/${l.fin_ms}/${l.parte === 'coro'}/${[...palabrasDeCoro(l)].join()}`)
    for (const p of l.palabras ?? []) poner(`${p.inicio_ms}/${p.fin_ms}`)
  }
  return `1${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`
}

/** La nota, si sigue valiendo para esta letra. */
export function calidadVigente(
  calidad: Calidad | null | undefined,
  letra: Pick<Letra, 'lineas' | 'offset_ms'> | null | undefined
): CalidadResumen | null {
  if (!calidad || !letra || calidad.huella !== huellaCalidad(letra)) return null
  return {
    nota: calidad.nota,
    revisarMs: calidad.tramos.reduce((s, t) => s + t.hasta_ms - t.desde_ms, 0),
    segundaEscucha: calidad.segunda_escucha
  }
}

const clave = (t: string): string =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u0302\u0304-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')

/** Parejas de palabras iguales en orden (subsecuencia común más larga). */
function emparejar(a: readonly string[], b: readonly string[]): [number, number][] {
  const m = b.length + 1
  const L = new Uint16Array((a.length + 1) * m)
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i * m + j] =
        a[i] === b[j]
          ? L[(i + 1) * m + j + 1]! + 1
          : Math.max(L[(i + 1) * m + j]!, L[i * m + j + 1]!)
  const pares: [number, number][] = []
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j] && L[i * m + j] === L[(i + 1) * m + j + 1]! + 1) pares.push([i++, j++])
    else if (L[(i + 1) * m + j]! >= L[i * m + j + 1]!) i++
    else j++
  }
  return pares
}

const mediana = (v: readonly number[]): number => {
  const o = [...v].sort((x, y) => x - y)
  return o[o.length >> 1] ?? 0
}

/** Un «oh», «ay» o «mmm»: voz, pero no letra que falte. */
const RELLENO = /^(?:(.)\1*h?|[aeiouy]+h?|(?:[aeiou]h?|[hy][aeiou])+|m+|la|na)$/

export interface EscuchasCalidad {
  duracionMs: number
  /** Lo que devolvió la sincronía para esta letra. */
  alineadas: readonly LineaAlineada[]
  /** Palabras de la segunda escucha; `null` si no la hay. */
  oidas: readonly PalabraOida[] | null
  sinLetra?: readonly Pick<HuecoVoz, 'desde_ms' | 'hasta_ms'>[]
  /** Dónde calla la voz, en tiempo de audio. */
  silencios?: readonly { desde_ms: number; hasta_ms: number }[]
  /** Inicio de cada línea según el `.lrc` de origen, por id y en tiempo de audio. */
  iniciosLrc?: ReadonlyMap<string, number>
  /** Texto de otras versiones de la letra. */
  otras?: readonly string[]
}

interface PalabraDistinta {
  ms: number
  escrita: string
  oida: string
  conOtra: boolean
}

/** Palabras sueltas de una línea que la segunda escucha, segura, oyó de otra forma. */
function palabrasDistintas(
  l: ElementoLetra,
  desdeMs: number,
  hastaMs: number,
  oidas: readonly PalabraOida[],
  otras: readonly string[]
): PalabraDistinta[] {
  const D = PARAMETROS_CALIDAD.distinta
  const coro = palabrasDeCoro(l)
  const escritas = tokenizarLinea(l.texto).flatMap((t, i) => {
    const c = clave(t)
    return c === '' ? [] : [{ texto: t, clave: c, coro: coro.has(i) }]
  })
  const dichas = oidas
    .filter((o) => o.inicio_ms < hastaMs && o.fin_ms > desdeMs + 150)
    .map((o) => ({ ...o, clave: clave(o.texto) }))
    .filter((o) => o.clave !== '')
  const pares = emparejar(
    escritas.map((p) => p.clave),
    dichas.map((p) => p.clave)
  )
  const salida: PalabraDistinta[] = []
  let [i, j] = [0, 0]
  for (const [a, b] of [...pares, [escritas.length, dichas.length] as const]) {
    const e = escritas.slice(i, a)
    const o = dichas.slice(j, b)
    const antes = dichas[j - 1]?.clave
    ;[i, j] = [a + 1, b + 1]
    if (e.length === 0 || o.length === 0 || Math.max(e.length, o.length) > D.maximo) continue
    if (e.some((p) => p.coro) || o.some((p) => p.seguridad < D.seguridad)) continue
    if (!o.some((p) => p.clave.length > 3 && !RELLENO.test(p.clave))) continue
    const oido = o.map((p) => p.clave)
    if (e.map((p) => p.clave).join('') === oido.join('')) continue
    const frase = ` ${[antes, ...oido, dichas[b]?.clave].filter(Boolean).join(' ')} `
    salida.push({
      ms: Math.max(0, o[0]!.inicio_ms),
      escrita: e.map((p) => p.texto).join(' '),
      oida: o.map((p) => p.texto.trim()).join(' '),
      conOtra: otras.some((t) => t.includes(frase))
    })
  }
  return salida
}

/** `null`: no hay nada que comparar (sin líneas con tiempos que juzgar). */
export function calcularCalidad(
  letra: Letra,
  {
    duracionMs,
    alineadas,
    oidas,
    sinLetra = [],
    silencios = [],
    iniciosLrc,
    otras = []
  }: EscuchasCalidad
): Omit<Calidad, 'fecha'> | null {
  const P = PARAMETROS_CALIDAD
  const offset = letra.offset_ms
  const aLaVez = solapadas(letra, duracionMs)
  const porId = new Map(alineadas.map((a) => [a.id, a]))
  const juzgable = (l: ElementoLetra): boolean =>
    l.tipo === 'linea' && clave(l.texto) !== '' && parteDe(l, letra) !== 'coro' && !aLaVez.has(l.id)
  const lineas = letra.lineas.filter(juzgable)
  if (lineas.length === 0) return null

  // 1. Finales de palabra de la letra frente a la segunda escucha.
  const lejos = new Map<string, number[]>()
  const todas: number[] = []
  if (oidas) {
    const propias: { clave: string; id: string; fin: number; cuenta: boolean }[] = []
    for (const l of letra.lineas) {
      if (l.tipo !== 'linea' || l.inicio_ms === null) continue
      const a = porId.get(l.id)
      const visibles = palabrasVisibles(l)
      const coincide = a?.inicio_ms != null && Math.abs(a.inicio_ms - l.inicio_ms - offset) <= 600
      const fines = visibles
        ? visibles.map((p) => p.fin_ms + offset)
        : coincide
          ? a.palabras.map((p) => p?.fin_ms ?? null)
          : []
      const coro = palabrasDeCoro(l)
      tokenizarLinea(l.texto).forEach((t, i) => {
        const c = clave(t)
        const fin = fines[i]
        // Las que no se juzgan también se emparejan, para que no se lleven la pareja de otra.
        if (c !== '' && fin != null)
          propias.push({ clave: c, id: l.id, fin, cuenta: juzgable(l) && !coro.has(i) })
      })
    }
    propias.sort((x, y) => x.fin - y.fin)
    const otras = oidas.filter((o) => o.seguridad > P.seguridadMinima && clave(o.texto) !== '')
    for (const [i, j] of emparejar(
      propias.map((p) => p.clave),
      otras.map((o) => clave(o.texto))
    )) {
      const p = propias[i]!
      if (!p.cuenta) continue
      const d = Math.abs(p.fin - otras[j]!.fin_ms)
      todas.push(d)
      lejos.set(p.id, [...(lejos.get(p.id) ?? []), d])
    }
  }

  // La primera palabra empieza mucho antes de cantarse: el inicio de verdad, si se sabe.
  const estirada = (l: ElementoLetra): boolean => {
    const E = P.estirada
    const p = palabrasVisibles(l)?.[0]
    if (!p || l.revisada || l.origen_inicio === 'manual') return false
    const [inicio, fin] = [p.inicio_ms + offset, p.fin_ms + offset]
    if (fin - inicio < E.duraMs) return false
    const c = clave(p.texto)
    const oida = oidas?.find((o) => clave(o.texto) === c && Math.abs(o.fin_ms - fin) <= E.mismaMs)
    const lrc = iniciosLrc?.get(l.id)
    // Un `.lrc` de otra grabación puede ir por su lado: solo vale si cae dentro de la palabra.
    const segunLrc = lrc !== undefined && lrc < fin + E.mismaMs ? lrc : undefined
    if ([oida?.inicio_ms, segunLrc].some((x) => x !== undefined && x - inicio >= E.tardeMs))
      return true
    if (oida || segunLrc !== undefined || fin - inicio < E.solaMs) return false
    return silencios.some(
      (s) => Math.min(s.hasta_ms, fin) - Math.max(s.desde_ms, inicio) >= E.silencioMs
    )
  }
  const estiradas = new Set(lineas.filter(estirada).map((l) => l.id))

  // 2. Cada línea: qué dicen de ella las dos escuchas.
  const enDuda = lineas.filter((l) => {
    if (l.revisada) return false
    if (estiradas.has(l.id)) return true
    if (l.inicio_ms === null || l.alineacion?.confianza === 0) return true
    const pares = lejos.get(l.id)
    const separadas = pares && pares.length >= 2 ? mediana(pares) : null
    if (separadas !== null && separadas > P.lineaLejosMs) return true
    if (separadas !== null && separadas <= P.cercaMs) return false
    const a = porId.get(l.id)
    if (!a || a.confianza === null || a.inicio_ms === null) return false
    if (a.confianza < P.confianzaMinima) return true
    return (
      a.confianza >= P.confianzaFiable &&
      Math.abs(a.inicio_ms - l.inicio_ms - offset) > P.lineaLejosMs
    )
  })

  // 3. Voz sin letra donde la segunda escucha oyó palabras de verdad.
  const faltan = oidas
    ? sinLetra.filter((h) => {
        const dichas = oidas
          .filter((o) => o.inicio_ms >= h.desde_ms - 300 && o.fin_ms <= h.hasta_ms + 300)
          .filter((o) => o.seguridad > 0.6)
          .map((o) => clave(o.texto))
        return (
          new Set(dichas.filter((c) => c.length > 2 && !RELLENO.test(c))).size >=
          P.palabrasQueFaltan
        )
      })
    : []

  // 4. Palabras que se oyeron distintas: cuentan poco, casi siempre se equivoca quien escucha.
  const normales = otras.map((t) => ` ${t.split(/\s+/).map(clave).filter(Boolean).join(' ')} `)
  const distintas = oidas
    ? lineas.flatMap((l) => {
        const fin = finEfectivo(letra, l.id, duracionMs)
        return l.revisada || l.inicio_ms === null || fin === null
          ? []
          : palabrasDistintas(l, l.inicio_ms + offset, fin + offset, oidas, normales)
      })
    : []
  const D = P.distinta
  const puntos =
    enDuda.length + distintas.reduce((s, d) => s + (d.conOtra ? D.pesoConOtra : D.peso), 0)

  const dudosas = puntos / lineas.length
  // Entre varias voces el transcriptor salta de una a otra y empareja mal palabras sueltas: solo cuentan las
  // líneas enteras. Medido con un dúo hecho a mano, que salía «para revisar» con 3 s en duda.
  const variasVoces = aLaVez.size > 0 || variosCantantes(letra)
  const cerca =
    !variasVoces && todas.length >= P.paresMinimos
      ? todas.filter((d) => d <= P.cercaMs).length / todas.length
      : 1
  // Una sola línea en duda no quita la buena nota a una letra corta.
  const cabe = (n: { dudosas: number; cerca: number }, sueltas: number): boolean =>
    (dudosas <= n.dudosas || puntos <= sueltas) && cerca >= n.cerca
  const nota: Nota =
    faltan.length === 0 && cabe(P.buena, 1) ? 'buena' : cabe(P.repasar, 2) ? 'repasar' : 'revisar'

  const tramos: Calidad['tramos'] = [
    ...enDuda.flatMap((l) => {
      const fin = finEfectivo(letra, l.id, duracionMs)
      return l.inicio_ms === null || fin === null
        ? []
        : [
            {
              desde_ms: l.inicio_ms + offset,
              hasta_ms: fin + offset,
              ...(estiradas.has(l.id) && { motivo: 'inicio' as const })
            }
          ]
    }),
    ...faltan.map(({ desde_ms, hasta_ms }) => ({ desde_ms, hasta_ms }))
  ]
    .map((t) => ({
      ...t,
      desde_ms: Math.max(0, t.desde_ms),
      hasta_ms: Math.min(duracionMs, t.hasta_ms)
    }))
    .filter((t) => t.hasta_ms > t.desde_ms)
    .sort((x, y) => x.desde_ms - y.desde_ms)
  const unidos: Calidad['tramos'] = []
  for (const t of tramos) {
    const u = unidos.at(-1)
    // Cada inicio adelantado conserva su propio minuto.
    if (u && t.desde_ms <= u.hasta_ms && !t.motivo && !u.motivo)
      u.hasta_ms = Math.max(u.hasta_ms, t.hasta_ms)
    else unidos.push(t)
  }
  return {
    nota,
    tramos: unidos.slice(0, 500),
    ...(distintas.length > 0 && {
      palabras: distintas.slice(0, 100).map(({ ms, escrita, oida }) => ({ ms, escrita, oida }))
    }),
    segunda_escucha: oidas !== null,
    huella: huellaCalidad(letra)
  }
}
