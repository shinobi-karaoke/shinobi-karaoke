import { z } from 'zod'
import { IDIOMAS_VOZ, idiomaDeLinea, type IdiomaVoz } from './idioma'
import {
  DURACION_MINIMA_PALABRA_MS,
  chocan,
  sinPalabras,
  tienePalabrasManuales,
  tokenizarLinea,
  validarInvariantesLetra,
  type ElementoLetra,
  type Letra,
  type Palabra
} from './letra'
import { PARAMETROS_DUDOSAS } from './dudosas'

/**
 * Sincronizar la letra con la voz (ADR 0028 y 0047): qué se le pide al worker y cómo se aplica lo que
 * responde. Puro. El worker trabaja en tiempo de audio; la letra guarda `audio = tiempo + offset_ms`.
 */

export const argsAlinearSchema = z.strictObject({
  entrada: z.string().min(1),
  modelo_dir: z.string().min(1),
  dispositivo: z.enum(['cpu', 'cuda']),
  lineas: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(200),
        idioma: z.enum(IDIOMAS_VOZ),
        palabras: z.array(z.string()).max(200),
        desde_ms: z.number().int().nonnegative().optional()
      })
    )
    .min(1)
    .max(2000)
})
export type ArgsAlinear = z.infer<typeof argsAlinearSchema>

const ms = z.number().int().nonnegative()
const confianza = z.number().min(0).max(1)
export const lineaAlineadaSchema = z.object({
  id: z.string(),
  inicio_ms: ms.nullable(),
  fin_ms: ms.nullable(),
  confianza: confianza.nullable(),
  palabras: z.array(z.object({ inicio_ms: ms, fin_ms: ms, confianza }).nullable())
})
export type LineaAlineada = z.infer<typeof lineaAlineadaSchema>
export const resultadoSincronizarSchema = z.object({ lineas: z.array(lineaAlineadaSchema) })

/** Borrador de la letra que escribe `transcribir-voz`. Los tiempos son aproximados. */
export const resultadoTranscribirSchema = z.object({
  idioma: z.enum(IDIOMAS_VOZ),
  seguridad_idioma: z.number(),
  lineas: z
    .array(z.object({ texto: z.string().min(1), inicio_ms: ms, fin_ms: ms, dudosa: z.boolean() }))
    .min(1)
})
export type ResultadoTranscribir = z.infer<typeof resultadoTranscribirSchema>

/** Líneas con texto, en su orden, cada una con su idioma. */
export function peticionLineas(
  lineas: readonly (Pick<ElementoLetra, 'id' | 'tipo' | 'texto'> & {
    desde_ms?: number | undefined
  })[],
  principal: IdiomaVoz,
  mezcla: boolean
): ArgsAlinear['lineas'] {
  return lineas
    .filter((l) => l.tipo === 'linea' && l.texto.trim() !== '')
    .map((l) => ({
      id: l.id,
      idioma: mezcla ? idiomaDeLinea(l.texto, principal) : principal,
      palabras: tokenizarLinea(l.texto),
      ...(l.desde_ms === undefined ? {} : { desde_ms: l.desde_ms })
    }))
}

/** Inicio que la sincronía no puede mover: el que puso el usuario o el de una línea con palabras a mano. */
const inicioAMano = (l: ElementoLetra): boolean =>
  l.inicio_ms !== null && (l.origen_inicio === 'manual' || tienePalabrasManuales(l))

/** Líneas que el editor manda a sincronizar, con los inicios puestos a mano en tiempo de audio. */
export function lineasParaSincronizar(
  letra: Letra
): { id: string; texto: string; desde_ms?: number }[] {
  return letra.lineas
    .filter((l) => l.tipo === 'linea')
    .map((l) => ({
      id: l.id,
      texto: l.texto,
      ...(inicioAMano(l) ? { desde_ms: Math.max(0, l.inicio_ms! + letra.offset_ms) } : {})
    }))
}

export interface OpcionesSincronia {
  duracionMs: number
  /** Líneas que ya venían dudosas (de escribir la letra): lo siguen siendo aunque suenen claras. */
  dudosas?: ReadonlySet<string>
}

export interface SincroniaAplicada {
  letra: Letra
  /** Líneas cuyo inicio, fin o palabras cambian. */
  cambiadas: string[]
  /** Líneas que conviene escuchar. */
  dudosas: string[]
  /** Líneas con palabras hechas a mano: no se tocan. */
  respetadas: number
}

const acotar = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), b)

/** Palabras contiguas y ordenadas dentro de [inicio, fin]; `null` si no caben. */
function encajarPalabras(
  textos: readonly string[],
  tiempos: LineaAlineada['palabras'],
  offset: number,
  inicio: number,
  fin: number
): Palabra[] | null {
  if (textos.length === 0 || textos.length !== tiempos.length) return null
  const salida: Palabra[] = []
  for (let i = 0; i < textos.length; i++) {
    const t = tiempos[i]
    const previa = salida.at(-1)
    // Un signo suelto no suena: ocupa un instante detrás de la palabra anterior.
    const desde = Math.max(t ? t.inicio_ms - offset : inicio, previa?.fin_ms ?? inicio, inicio)
    const hasta = Math.max(t ? t.fin_ms - offset : 0, desde + DURACION_MINIMA_PALABRA_MS)
    salida.push({ texto: textos[i]!, inicio_ms: desde, fin_ms: hasta })
  }
  // La siguiente palabra manda sobre el final de la anterior.
  for (let i = 0; i < salida.length; i++) {
    const p = salida[i]!
    p.fin_ms = Math.min(p.fin_ms, salida[i + 1]?.inicio_ms ?? fin)
    if (p.fin_ms - p.inicio_ms < DURACION_MINIMA_PALABRA_MS) return null
  }
  return salida
}

/**
 * Pone los tiempos escuchados. Respeta lo hecho a mano: una línea con palabras a mano no se toca y un fin
 * fijado a mano se conserva. Con poca confianza se deja el inicio que hubiera y la línea queda dudosa.
 */
export function aplicarSincronia(
  letra: Letra,
  alineadas: readonly LineaAlineada[],
  { duracionMs, dudosas: yaDudosas }: OpcionesSincronia
): SincroniaAplicada {
  const porId = new Map(alineadas.map((a) => [a.id, a]))
  const offset = letra.offset_ms
  let respetadas = 0

  // 1. Inicios.
  const lineas = letra.lineas.map((el): ElementoLetra => {
    const a = porId.get(el.id)
    if (el.tipo !== 'linea' || !a || a.inicio_ms === null || a.confianza === null) return el
    if (tienePalabrasManuales(el)) {
      respetadas++
      return el
    }
    const segura = a.confianza >= PARAMETROS_DUDOSAS.confianzaMinima
    const inicio =
      (segura && !inicioAMano(el)) || el.inicio_ms === null
        ? Math.max(0, a.inicio_ms - offset)
        : el.inicio_ms
    return {
      ...sinPalabras(el),
      inicio_ms: inicio,
      alineacion: { confianza: yaDudosas?.has(el.id) ? 0 : a.confianza }
    }
  })
  ordenarInicios(lineas, letra.lineas, porId)

  // 2. Fines y palabras, ya con los inicios definitivos.
  for (let i = 0; i < lineas.length; i++) {
    const el = lineas[i]!
    const a = porId.get(el.id)
    if (el.tipo !== 'linea' || !a || el.inicio_ms === null || tienePalabrasManuales(el)) continue
    if (a.fin_ms === null || a.confianza === null) continue
    const siguiente = lineas.slice(i + 1).find((s) => s.inicio_ms !== null && chocan(el, s, letra))
    const tope = siguiente?.inicio_ms ?? Math.max(duracionMs - offset, el.inicio_ms + 1)
    const aMano = el.fin_ms !== null && el.origen_fin === undefined
    if (aMano) {
      if (el.fin_ms! <= el.inicio_ms || el.fin_ms! > tope) {
        el.fin_ms = null
      }
    } else if (a.confianza >= PARAMETROS_DUDOSAS.confianzaMinima) {
      const fin = Math.round(acotar(a.fin_ms - offset, 0, tope))
      if (fin > el.inicio_ms) {
        el.fin_ms = fin
        el.origen_fin = 'alineacion'
      }
    } else if (el.fin_ms !== null && (el.fin_ms <= el.inicio_ms || el.fin_ms > tope)) {
      el.fin_ms = null
    }
    if (el.fin_ms === null) delete el.origen_fin
    if (a.confianza < PARAMETROS_DUDOSAS.confianzaMinima) continue
    const palabras = encajarPalabras(
      tokenizarLinea(el.texto),
      a.palabras,
      offset,
      el.inicio_ms,
      el.fin_ms ?? tope
    )
    if (palabras) {
      el.palabras = palabras
      el.origen_palabras = 'auto'
    }
  }

  const nueva: Letra = { ...letra, lineas }
  // Red de seguridad: antes que guardar una letra no válida, se deja como estaba.
  if (validarInvariantesLetra(lineas, letra).length > 0)
    return { letra, cambiadas: [], dudosas: [], respetadas }
  const cambiadas = lineas
    .filter((l, i) => {
      const antes = letra.lineas[i]!
      return (
        l.inicio_ms !== antes.inicio_ms ||
        l.fin_ms !== antes.fin_ms ||
        JSON.stringify(l.palabras) !== JSON.stringify(antes.palabras)
      )
    })
    .map((l) => l.id)
  return {
    letra: nueva,
    cambiadas,
    dudosas: lineas
      .filter((l) => l.alineacion && l.alineacion.confianza < PARAMETROS_DUDOSAS.confianzaMinima)
      .map((l) => l.id),
    respetadas
  }
}

/**
 * Los inicios deben crecer. Donde no lo hacen, cede el que menos confianza tiene: primero prueba el tiempo
 * escuchado, luego el que tenía, y si ninguno cabe entre sus vecinos se queda sin inicio.
 */
function ordenarInicios(
  lineas: ElementoLetra[],
  antes: readonly ElementoLetra[],
  porId: ReadonlyMap<string, LineaAlineada>
): void {
  // Lo más fiable primero: lo hecho a mano, luego por confianza.
  const peso = (i: number): number =>
    porId.has(lineas[i]!.id) && !inicioAMano(lineas[i]!)
      ? (lineas[i]!.alineacion?.confianza ?? 0)
      : lineas[i]!.tipo === 'pausa'
        ? -1
        : 2
  const orden = lineas.map((_, i) => i).filter((i) => lineas[i]!.inicio_ms !== null)
  orden.sort((a, b) => peso(b) - peso(a) || a - b)
  const fijos: number[] = []
  for (const i of orden) {
    const el = lineas[i]!
    let min = -1
    let max = Infinity
    for (const j of fijos) {
      const t = lineas[j]!.inicio_ms!
      if (j < i) min = Math.max(min, t)
      else max = Math.min(max, t)
    }
    const cabe = (t: number | null | undefined): t is number => t != null && t > min && t < max
    if (!cabe(el.inicio_ms)) {
      const previo = antes[i]!.inicio_ms
      if (cabe(previo)) el.inicio_ms = previo
      else {
        lineas[i] = { ...sinPalabras(el), inicio_ms: null, fin_ms: null }
        delete lineas[i]!.origen_fin
        continue
      }
    }
    fijos.push(i)
  }
}
