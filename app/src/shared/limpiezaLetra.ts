/**
 * Renglones de una letra pegada que no parecen cantarse (propuesta 029, spec 05). Reglas puras: aquí solo se
 * propone; quien edita decide qué se aplica.
 */

export type TipoHallazgo = 'seccion' | 'credito' | 'repetirVerso' | 'repetirEstrofa'

export interface Hallazgo {
  /** Renglón del texto, desde 0. */
  renglon: number
  texto: string
  tipo: TipoHallazgo
  /** Veces que se canta en total (solo en `repetir…`). */
  veces?: number
}

const MAX_VECES = 8
const NOMBRES =
  'estribillo|pre[- ]?estribillo|post[- ]?estribillo|coro|pre[- ]?coro|post[- ]?coro|verso|estrofa|intro|introducci[oó]n|outro|interludio|instrumental|chorus|pre[- ]?chorus|post[- ]?chorus|verse|bridge|hook|refrain|interlude'
/** También son palabras de un verso: solas y sin más señas no cuentan. */
const AMBIGUOS = 'puente|solo|final|parte'
const ORDEN = '(?:\\s+(?:\\d{1,2}|[ivx]{1,4}))'
const SECCION = [
  /^\[[^\]]*\]$/,
  new RegExp(`^\\(?(?:${NOMBRES})${ORDEN}?\\s*\\)?\\s*:?$`, 'i'),
  new RegExp(`^(?:${AMBIGUOS})(?:${ORDEN}\\s*:?|\\s*:)$`, 'i'),
  new RegExp(`^\\((?:${AMBIGUOS})${ORDEN}?\\)$`, 'i')
]
const CREDITO = [
  /^(?:letra(?: y m[uú]sica)?|m[uú]sica|compositor(?:es|as?)?|autor(?:es|as?)?|productor(?:es|as?)?|fuente|lyrics|music|composers?|writers?|producers?|source)(?: (?:de|por|by))?\s*:/i,
  /^(?:escrit[ao] por|compuest[ao] por|producid[ao] por|written by|composed by|produced by|lyrics by)\b/i,
  /^(?:https?:\/\/|www\.)\S+$/i,
  /^(?:©|\(c\)\s|copyright\b)/i,
  /^\d*embed$/i,
  /^you might also like$/i
]
/** «Letra de Tal canción» encabeza muchas páginas; en medio podría ser un verso. */
const ENCABEZADO = /^(?:letra de|lyrics (?:of|to))\s+\S/i
const VECES = '(?:[x×]\\s?(\\d)|(\\d)\\s?[x×]|(bis))'
const SOLO_VECES = new RegExp(`^[([]?\\s*${VECES}\\s*[)\\]]?$`, 'i')
const VERSO_CON_VECES = new RegExp(`^(.*\\S)\\s*[([]\\s*${VECES}\\s*[)\\]]$`, 'i')

function vecesDe(grupos: (string | undefined)[]): number | null {
  const n = grupos[2] ? 2 : Number(grupos[0] ?? grupos[1])
  return n >= 2 && n <= MAX_VECES ? n : null
}

const renglones = (texto: string): string[] => texto.split(/\r\n|\r|\n/)

export function buscarHallazgos(texto: string): Hallazgo[] {
  const todos = renglones(texto)
  const primero = todos.findIndex((r) => r.trim() !== '')
  let hayVersos = false
  return todos.flatMap((crudo, renglon): Hallazgo[] => {
    const r = crudo.trim()
    if (!r) return []
    const base = { renglon, texto: r }
    const solas = SOLO_VECES.exec(r)
    if (solas) {
      const veces = vecesDe(solas.slice(1))
      return veces && hayVersos ? [{ ...base, tipo: 'repetirEstrofa', veces }] : []
    }
    if (SECCION.some((e) => e.test(r))) return [{ ...base, tipo: 'seccion' }]
    if (CREDITO.some((e) => e.test(r)) || (renglon === primero && ENCABEZADO.test(r))) {
      return [{ ...base, tipo: 'credito' }]
    }
    hayVersos = true
    const con = VERSO_CON_VECES.exec(r)
    const veces = con && vecesDe(con.slice(2))
    return veces ? [{ ...base, tipo: 'repetirVerso', veces }] : []
  })
}

/** El texto con esos hallazgos aplicados: quita o repite, sin dejar huecos de más. */
export function aplicarHallazgos(texto: string, elegidos: readonly Hallazgo[]): string {
  const porRenglon = new Map(elegidos.map((h) => [h.renglon, h]))
  const noCantados = new Set(
    buscarHallazgos(texto)
      .filter((h) => h.tipo === 'seccion' || h.tipo === 'credito')
      .map((h) => h.texto)
  )
  const salida: string[] = []
  renglones(texto).forEach((r, i) => {
    const h = porRenglon.get(i)
    if (!h) {
      salida.push(r)
      return
    }
    if (h.tipo === 'repetirVerso') {
      const verso = VERSO_CON_VECES.exec(r.trim())?.[1] ?? r
      for (let n = 0; n < h.veces!; n++) salida.push(verso)
    } else if (h.tipo === 'repetirEstrofa') {
      while (salida.at(-1)?.trim() === '') salida.pop()
      let desde = salida.length
      while (desde > 0 && salida[desde - 1]!.trim() !== '') desde--
      const estrofa = salida.slice(desde).filter((v) => !noCantados.has(v.trim()))
      for (let n = 1; n < h.veces!; n++) salida.push('', ...estrofa)
    }
  })
  return salida
    .join('\n')
    .replace(/\n(?:[ \t]*\n){2,}/g, '\n\n')
    .replace(/^\s*\n|\s+$/g, '')
}
