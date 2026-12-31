import { conTexto, tokenizarLinea } from '../apoyo'
import {
  DURACION_MINIMA_PALABRA_MS,
  finEfectivo,
  validarInvariantesLetra,
  type ElementoLetra,
  type Letra,
  type Palabra
} from '../letra'
import { normalizarReparto } from '../reparto'

/*
 * Cambiar una palabra escrita por la que se oyó (propuesta 074). Se canta en el mismo sitio, así que los
 * tiempos se conservan. Puro.
 */

/** Una palabra dudosa de la nota de calidad: `ms`, en tiempo de audio. */
export interface PalabraDudosa {
  ms: number
  escrita: string
  oida: string
}

const BORDES = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su

/** Lo oído con la puntuación y la mayúscula inicial de lo escrito. */
export function comoEstabaEscrita(escrita: string, oida: string): string {
  const [, antes = '', dentro = '', despues = ''] = BORDES.exec(escrita) ?? []
  const nueva = tokenizarLinea(oida).join(' ').replace(BORDES, '$2')
  const inicial = [...nueva][0] ?? ''
  const conMayuscula = /^\p{Lu}/u.test(dentro)
  return `${antes}${conMayuscula ? inicial.toUpperCase() : inicial.toLowerCase()}${nueva.slice(inicial.length)}${despues}`
}

/** Reparte el tramo de las palabras que se van entre las nuevas, según su largo; `null` si no caben. */
function repartir(viejas: readonly Palabra[], nuevas: readonly string[]): Palabra[] | null {
  if (viejas.length === nuevas.length) return viejas.map((p, i) => ({ ...p, texto: nuevas[i]! }))
  const inicio = viejas[0]!.inicio_ms
  const dura = viejas.at(-1)!.fin_ms - inicio
  if (dura < nuevas.length * DURACION_MINIMA_PALABRA_MS) return null
  const libre = dura - nuevas.length * DURACION_MINIMA_PALABRA_MS
  const total = nuevas.reduce((s, t) => s + t.length, 0)
  let letras = 0
  const corte = (i: number): number =>
    inicio + i * DURACION_MINIMA_PALABRA_MS + Math.round((libre * letras) / total)
  return nuevas.map((texto, i) => {
    const inicio_ms = corte(i)
    letras += texto.length
    return { texto, inicio_ms, fin_ms: corte(i + 1) }
  })
}

/** La letra con esa palabra cambiada; `null` si ya no está donde se oyó. */
export function usarPalabraOida(
  letra: Letra,
  { ms, escrita, oida }: PalabraDudosa,
  duracionMs: number
): Letra | null {
  const buscadas = tokenizarLinea(escrita)
  const nuevas = tokenizarLinea(comoEstabaEscrita(escrita, oida))
  if (buscadas.length === 0 || nuevas.length === 0) return null
  const t = ms - letra.offset_ms
  let mejor: { linea: ElementoLetra; en: number; lejos: number } | null = null
  for (const linea of letra.lineas) {
    if (linea.tipo !== 'linea' || linea.inicio_ms === null) continue
    const fin = finEfectivo(letra, linea.id, duracionMs) ?? linea.inicio_ms
    // El transcriptor adelanta alrededor de 1 s la primera palabra de un verso.
    if (t < linea.inicio_ms - 1500 || t > fin + 500) continue
    const tokens = tokenizarLinea(linea.texto)
    for (let en = 0; en + buscadas.length <= tokens.length; en++) {
      if (!buscadas.every((b, k) => tokens[en + k] === b)) continue
      const suena =
        linea.palabras?.[en]?.inicio_ms ??
        linea.inicio_ms + ((fin - linea.inicio_ms) * en) / tokens.length
      const lejos = Math.abs(suena - t)
      if (!mejor || lejos < mejor.lejos) mejor = { linea, en, lejos }
    }
  }
  if (!mejor) return null
  const { linea, en } = mejor
  const tokens = tokenizarLinea(linea.texto)
  const texto = tokens.toSpliced(en, buscadas.length, ...nuevas).join(' ')
  const cambiada = conTexto(linea, texto)
  if (linea.palabras?.length === tokens.length) {
    const puestas = repartir(linea.palabras.slice(en, en + buscadas.length), nuevas)
    if (puestas) cambiada.palabras = linea.palabras.toSpliced(en, buscadas.length, ...puestas)
    else {
      cambiada.palabras = null
      delete cambiada.origen_palabras
    }
  }
  const lineas = letra.lineas.map((l) => (l === linea ? cambiada : l))
  return validarInvariantesLetra(lineas, letra).length > 0
    ? null
    : normalizarReparto({ ...letra, lineas })
}
