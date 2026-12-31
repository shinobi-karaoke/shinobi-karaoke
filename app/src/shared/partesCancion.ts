import { tramosDeLetra } from './solapes'
import type { ElementoLetra, Letra } from './letra'
import type { Seccion } from './secciones'

/*
 * Partes de la canción (propuesta 052): intro, estrofa, estribillo… Una marca en la línea donde empieza la
 * parte (`lineas[].seccion`); dura hasta la siguiente marca. Puro.
 */

export interface ParteCancion {
  /** Línea en la que empieza. */
  id: string
  seccion: Seccion
  /** «Estrofa 2»: número entre las de su tipo si hay más de una; el estribillo es siempre el mismo. */
  numero: number | null
  /** Tiempo de letra; `null` si la línea no tiene inicio. */
  inicioMs: number | null
  /** Fin de su última línea con tiempos. */
  finMs: number | null
}

/** Partes marcadas, en orden. */
export function partesDeCancion(
  letra: Pick<Letra, 'lineas' | 'offset_ms' | 'partes'>,
  duracionMs: number
): ParteCancion[] {
  const fines = new Map(tramosDeLetra(letra, duracionMs).map((t) => [t.id, t.b]))
  const salida: ParteCancion[] = []
  for (const l of letra.lineas) {
    if (l.tipo !== 'linea') continue
    if (l.seccion) {
      salida.push({
        id: l.id,
        seccion: l.seccion,
        numero: null,
        inicioMs: l.inicio_ms,
        finMs: null
      })
    }
    const actual = salida.at(-1)
    const fin = fines.get(l.id)
    if (actual && fin !== undefined) actual.finMs = Math.max(actual.finMs ?? 0, fin)
  }
  for (const s of ['estrofa', 'puente'] as const) {
    const suyas = salida.filter((p) => p.seccion === s)
    if (suyas.length > 1) suyas.forEach((p, i) => (p.numero = i + 1))
  }
  return salida
}

/** Pone o quita (`null`) la parte que empieza en una línea. */
export function marcarSeccion<L extends Pick<Letra, 'lineas'>>(
  letra: L,
  id: string,
  seccion: Seccion | null
): L {
  return {
    ...letra,
    lineas: letra.lineas.map((l) => {
      if (l.id !== id || l.tipo !== 'linea') return l
      const copia = { ...l }
      if (seccion) copia.seccion = seccion
      else delete copia.seccion
      return copia
    })
  }
}

const clave = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Silencio entre versos que separa partes cuando la letra no trae pausas. */
const HUECO_PARTE_MS = 4000
/** Un estribillo se reconoce por al menos estos versos seguidos que vuelven. */
const VERSOS_ESTRIBILLO = 2

/**
 * Partes que se adivinan por los versos repetidos: el grupo de versos seguidos que más vuelve es el
 * estribillo; lo demás, estrofas. Lo que solo suena una vez entre los dos últimos estribillos se propone como
 * puente, y lo que sigue al último, como final. Sin nada que se repita no propone nada.
 */
export function sugerirPartes(letra: Pick<Letra, 'lineas'>): Map<string, Seccion> {
  const lineas: { id: string; clave: string; corte: boolean }[] = []
  let previa: ElementoLetra | null = null
  let pausa = true
  for (const l of letra.lineas) {
    if (l.tipo === 'pausa') {
      pausa = true
      continue
    }
    const fin = previa?.fin_ms ?? previa?.inicio_ms ?? null
    const lejos = fin !== null && l.inicio_ms !== null && l.inicio_ms - fin >= HUECO_PARTE_MS
    lineas.push({ id: l.id, clave: clave(l.texto), corte: pausa || lejos })
    previa = l
    pausa = false
  }
  const n = lineas.length
  const igual = (i: number, j: number): boolean =>
    lineas[i]!.clave !== '' && lineas[i]!.clave === lineas[j]!.clave

  // El tramo repetido que más canción cubre, sin solaparse consigo mismo.
  let mejor: { veces: number[]; largo: number } | null = null
  for (let i = 0; i < n; i++) {
    let maximo = 0
    for (let j = i + 1; j < n; j++) {
      let k = 0
      while (j + k < n && i + k < j && igual(i + k, j + k)) k++
      maximo = Math.max(maximo, k)
    }
    for (let largo = VERSOS_ESTRIBILLO; largo <= maximo; largo++) {
      // Un mismo verso repetido seguido («oh, oh») no es un estribillo.
      if (new Set(lineas.slice(i, i + largo).map((l) => l.clave)).size < VERSOS_ESTRIBILLO) continue
      const veces = [i]
      for (let j = i + largo; j + largo <= n; j++) {
        let k = 0
        while (k < largo && igual(i + k, j + k)) k++
        if (k === largo) {
          veces.push(j)
          j += largo - 1
        }
      }
      if (veces.length < 2) continue
      const cubre = veces.length * largo
      if (!mejor || cubre > mejor.veces.length * mejor.largo) mejor = { veces, largo }
    }
  }
  const salida = new Map<string, Seccion>()
  if (!mejor) return salida
  const { veces, largo } = mejor
  const enEstribillo = new Set(veces.flatMap((v) => Array.from({ length: largo }, (_, k) => v + k)))
  // Dos estribillos seguidos son uno largo.
  for (const v of veces) if (!enEstribillo.has(v - 1)) salida.set(lineas[v]!.id, 'estribillo')
  for (let i = 0; i < n; i++) {
    if (enEstribillo.has(i)) continue
    if (i === 0 || enEstribillo.has(i - 1) || lineas[i]!.corte) salida.set(lineas[i]!.id, 'estrofa')
  }
  const ultimo = veces.at(-1)!
  const penultimo = veces.at(-2)!
  const entre = lineas.slice(penultimo + largo, ultimo)
  if (veces.length >= 3 && entre.length > 0) {
    entre.forEach((l, i) => {
      if (i === 0) salida.set(l.id, 'puente')
      else salida.delete(l.id)
    })
  }
  const despues = lineas.slice(ultimo + largo)
  despues.forEach((l, i) => {
    if (i === 0) salida.set(l.id, 'final')
    else salida.delete(l.id)
  })
  return salida
}
