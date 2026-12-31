import { entreParentesis } from './reparto'
import { tokenizarLinea, type ElementoLetra } from './letra'
import type { LineaAlineada } from './sincronia'

/**
 * Elegir y pulir la letra por lo que se oye (ADR 0051). Todo puro: lo usa la preparación automática. Los
 * umbrales salen de 68 canciones reales; las cifras están en el ADR.
 */

/** Con menos parecido, lo que se oye no es esa letra. La propia pasa de 0,5; una ajena no llega a 0,12. */
export const PARECIDO_MINIMO = 0.5
/** Al alinearla: la propia da 0,41 o más de confianza media; una ajena, como mucho 0,31. */
export const CONFIANZA_MINIMA = 0.35
/** Una línea por debajo de esto no se ha encontrado en la voz. */
export const CONFIANZA_LINEA = 0.2
/** Parte de las líneas que puede faltar en la voz (versos que esta versión no canta). */
export const LINEAS_PERDIDAS_MAXIMAS = 0.35
/** Lo escrito desde la voz que ni así aparece en ella se lo inventó el modelo. */
export const CONFIANZA_OIDA_MINIMA = 0.1
/** Lo mismo para lo que Whisper suele escribir donde nadie canta: despedidas y avisos de video. */
export const CONFIANZA_MULETILLA = 0.5
const MULETILLA =
  /^((muchas )?gracias( por( ver( el( video)?)?)?)?|(por )?ver el video|(suscribete( al canal)?|al canal)|subtitulos .*|(muito )?obrigad[oa]( por assistir)?|inscreva se( no canal)?|thank(s| you)( so much)? for watching|subtitles by .*)$/
/** Un verso más largo se parte por su pausa más larga. */
export const MAX_LETRAS_VERSO = 50
const MIN_PALABRAS_VERSO = 8
/** Ninguna mitad se queda con menos palabras. */
const MIN_PALABRAS_MITAD = 3
/** Tope de palabras que se comparan: ninguna canción se acerca, y acota el trabajo con un archivo ajeno. */
const MAX_PALABRAS = 4000

/** Palabras sin mayúsculas, tildes (salvo la ñ) ni signos. */
export function palabrasDe(texto: string): string[] {
  return texto
    .toLowerCase()
    .replace(/’/g, "'")
    .normalize('NFD')
    .replace(/(?!\u0303)\p{M}/gu, '')
    .normalize('NFC')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p !== '')
}

/** De 0 a 1: parte de la letra que se oye tal cual y en su orden (1 − palabras distintas / palabras). */
export function parecidoConLoOido(letra: readonly string[], oido: readonly string[]): number {
  const a = letra.slice(0, MAX_PALABRAS)
  const b = oido.slice(0, MAX_PALABRAS)
  if (a.length === 0) return 0
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= b.length; j++) {
      nueva.push(
        Math.min(fila[j]! + 1, nueva[j - 1]! + 1, fila[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
      )
    }
    fila = nueva
  }
  return Math.max(0, 1 - fila[b.length]! / a.length)
}

export interface EncajeAlineado {
  confianza: number
  /** Parte de las líneas que no se encuentran en la voz. */
  perdidas: number
  /** Parte de la voz que queda dentro de alguna línea. */
  cubre: number
}

/** Cómo le sienta a la voz una letra ya alineada. `voz`: tramos en los que se canta; vacío = no se sabe. */
export function encajeAlineado(
  alineadas: readonly LineaAlineada[],
  voz: readonly (readonly [number, number])[]
): EncajeAlineado {
  const vivas = alineadas.filter((l) => l.confianza !== null)
  if (vivas.length === 0) return { confianza: 0, perdidas: 1, cubre: 0 }
  const total = voz.reduce((s, [a, b]) => s + b - a, 0)
  let dentro = 0
  for (const [a, b] of voz) {
    // Las líneas vienen en orden y sin pisarse.
    for (const l of vivas) {
      dentro += Math.max(0, Math.min(b, l.fin_ms ?? 0) - Math.max(a, l.inicio_ms ?? 0))
    }
  }
  return {
    confianza: vivas.reduce((s, l) => s + l.confianza!, 0) / vivas.length,
    perdidas: vivas.filter((l) => l.confianza! < CONFIANZA_LINEA).length / vivas.length,
    cubre: total === 0 ? 1 : Math.min(1, dentro / total)
  }
}

export const encajaAlineada = (e: EncajeAlineado): boolean =>
  e.confianza >= CONFIANZA_MINIMA && e.perdidas <= LINEAS_PERDIDAS_MAXIMAS

/** Para ordenar las que encajan: una letra a medias deja voz fuera y una de más pierde líneas. */
export const puntosAlineada = (e: EncajeAlineado): number => e.confianza + e.cubre - e.perdidas

/**
 * Líneas que el modelo escribió y no están en la voz. A las muletillas de video se les pide más: en un solo de
 * guitarra se alinean con el ruido y pasan el mínimo. Una que se cante de verdad se conserva.
 */
export function inventadas(
  alineadas: readonly LineaAlineada[],
  textos: ReadonlyMap<string, string>
): Set<string> {
  return new Set(
    alineadas
      .filter((l) => {
        const muletilla = MULETILLA.test(palabrasDe(textos.get(l.id) ?? '').join(' '))
        const minimo = muletilla ? CONFIANZA_MULETILLA : CONFIANZA_OIDA_MINIMA
        return l.confianza !== null && l.confianza < minimo
      })
      .map((l) => l.id)
  )
}

/**
 * Marca como coro las líneas enteras entre paréntesis. Si lo están todas, el paréntesis no dice nada y no
 * se marca ninguna.
 */
export function marcarCoros(lineas: readonly ElementoLetra[]): ElementoLetra[] {
  const esCoro = (l: ElementoLetra): boolean => l.tipo === 'linea' && entreParentesis(l.texto)
  if (lineas.every((l) => l.tipo !== 'linea' || esCoro(l))) return [...lineas]
  return lineas.map((l) => (esCoro(l) && !l.parte ? { ...l, parte: 'coro' as const } : l))
}

/** Palabra que abre la segunda mitad: la de la pausa más larga, mejor tras un signo y cerca del centro. */
function corteDe(textos: readonly string[], tiempos: LineaAlineada['palabras']): number | null {
  let mejor: { puntos: number; k: number } | null = null
  for (let k = MIN_PALABRAS_MITAD; k <= textos.length - MIN_PALABRAS_MITAD; k++) {
    const antes = tiempos[k - 1]
    const despues = tiempos[k]
    if (!antes || !despues) continue
    const puntos =
      despues.inicio_ms -
      antes.fin_ms +
      (/[,;.:?!…]$/.test(textos[k - 1]!) ? 350 : 0) -
      60 * Math.abs(k - textos.length / 2)
    if (!mejor || puntos > mejor.puntos) mejor = { puntos, k }
  }
  return mejor?.k ?? null
}

const mayuscula = (t: string): string => t.replace(/\p{L}/u, (c) => c.toUpperCase())

function partir(
  linea: ElementoLetra,
  alineada: LineaAlineada,
  nuevoId: () => string
): [ElementoLetra, LineaAlineada][] {
  const textos = tokenizarLinea(linea.texto)
  const { palabras } = alineada
  const k =
    linea.tipo === 'linea' &&
    linea.texto.length > MAX_LETRAS_VERSO &&
    textos.length >= MIN_PALABRAS_VERSO &&
    textos.length === palabras.length
      ? corteDe(textos, palabras)
      : null
  if (k === null) return [[linea, alineada]]
  const coro = entreParentesis(linea.texto)
  const media = (p: LineaAlineada['palabras']): number => {
    const c = p.flatMap((x) => (x ? [x.confianza] : []))
    return c.reduce((s, x) => s + x, 0) / c.length
  }
  const primera = palabras.slice(0, k)
  const segunda = palabras.slice(k)
  const id = nuevoId()
  return [
    ...partir(
      {
        ...linea,
        texto: textos.slice(0, k).join(' ') + (coro ? ')' : ''),
        fin_ms: null,
        palabras: null
      },
      {
        ...alineada,
        fin_ms: primera.at(-1)!.fin_ms,
        confianza: media(primera),
        palabras: primera
      },
      nuevoId
    ),
    ...partir(
      {
        ...linea,
        id,
        texto: (coro ? '(' : '') + mayuscula(textos.slice(k).join(' ')),
        inicio_ms: null,
        fin_ms: null,
        palabras: null
      },
      {
        ...alineada,
        id,
        inicio_ms: segunda[0]!.inicio_ms,
        confianza: media(segunda),
        palabras: segunda
      },
      nuevoId
    )
  ]
}

export interface VersosPartidos {
  lineas: ElementoLetra[]
  alineadas: LineaAlineada[]
  /** De qué línea sale cada mitad nueva. */
  origen: Map<string, string>
}

/** Parte los versos de más de 50 letras por su pausa más larga, con los tiempos ya escuchados. */
export function partirVersosLargos(
  lineas: readonly ElementoLetra[],
  alineadas: readonly LineaAlineada[],
  nuevoId: () => string = () => globalThis.crypto.randomUUID()
): VersosPartidos {
  const porId = new Map(alineadas.map((a) => [a.id, a]))
  const salida: VersosPartidos = { lineas: [], alineadas: [], origen: new Map() }
  for (const l of lineas) {
    const a = porId.get(l.id)
    if (!a) {
      salida.lineas.push(l)
      continue
    }
    for (const [linea, alineada] of partir(l, a, nuevoId)) {
      salida.lineas.push(linea)
      salida.alineadas.push(alineada)
      if (linea.id !== l.id) salida.origen.set(linea.id, l.id)
    }
  }
  return salida
}
