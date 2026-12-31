import type { ElementoLetra } from './letra'

/*
 * Coros de apoyo (ADR 0049): unas palabras de una línea las canta el coro, aunque la línea sea de un
 * cantante. Se guardan por posición (`palabras_coro: [[desde, hasta]]`, `hasta` sin incluir), así que valen
 * también sin sincronía por palabra. Puro y sin dependencias: lo usan el esquema, el editor y el render.
 */

/** Palabras `[desde, hasta)` de una línea. */
export type TramoPalabras = [number, number]
type LineaApoyo = Pick<ElementoLetra, 'texto'> &
  Partial<Pick<ElementoLetra, 'tipo' | 'parte' | 'palabras_coro'>>

/** Palabras de una línea: fragmentos separados por espacios (la puntuación va con su palabra). */
export function tokenizarLinea(texto: string): string[] {
  return texto
    .trim()
    .split(/\s+/)
    .filter((t) => t !== '')
}

/** Índices sueltos → tramos ordenados, sin repetir y unidos. */
export function aTramos(indices: Iterable<number>): TramoPalabras[] {
  const salida: TramoPalabras[] = []
  for (const i of [...new Set(indices)].sort((a, b) => a - b)) {
    const ultimo = salida.at(-1)
    if (ultimo && ultimo[1] === i) ultimo[1] = i + 1
    else salida.push([i, i + 1])
  }
  return salida
}

const indicesDe = (tramos: readonly TramoPalabras[], total: number): number[] =>
  tramos.flatMap(([a, b]) =>
    Array.from({ length: Math.max(0, Math.min(b, total) - Math.max(0, a)) }, (_, k) => k + a)
  )

/** Palabras de coro dentro de una línea de un cantante; vacío en una línea entera de coro (lo es toda). */
export function palabrasDeCoro(linea: LineaApoyo): ReadonlySet<number> {
  if (!linea.palabras_coro || linea.tipo === 'pausa' || linea.parte === 'coro') return new Set()
  return new Set(indicesDe(linea.palabras_coro, tokenizarLinea(linea.texto).length))
}

export const tienePalabrasDeCoro = (linea: LineaApoyo): boolean => palabrasDeCoro(linea).size > 0

/**
 * Forma canónica: tramos ordenados y dentro del texto. Si cubren la línea entera, la línea es de coro; en una
 * línea de coro o en una pausa no se guardan.
 */
export function normalizarApoyo(linea: ElementoLetra): ElementoLetra {
  if (linea.palabras_coro === undefined) return linea
  const { palabras_coro: antes, ...resto } = linea
  const coro = palabrasDeCoro(linea)
  if (coro.size === 0) return resto
  if (coro.size === tokenizarLinea(linea.texto).length) return { ...resto, parte: 'coro' }
  const tramos = aTramos(coro)
  return JSON.stringify(tramos) === JSON.stringify(antes)
    ? linea
    : { ...resto, palabras_coro: tramos }
}

/** Marca como coro justo esas palabras (ninguna = quita las marcas; todas = la línea entera es de coro). */
export function marcarPalabrasDeCoro(
  linea: ElementoLetra,
  indices: Iterable<number>
): ElementoLetra {
  const copia = { ...linea, palabras_coro: aTramos(indices) }
  if (linea.parte === 'coro') delete copia.parte
  return normalizarApoyo(copia)
}

/** Lo que va entre paréntesis en un texto, por palabras. Un paréntesis sin cerrar no cuenta. */
export function entreParentesis(texto: string): TramoPalabras[] {
  const tokens = tokenizarLinea(texto)
  const salida: TramoPalabras[] = []
  let desde = -1
  tokens.forEach((t, i) => {
    // «(oh)» y «palabra(eh)»: solo cuenta la palabra que empieza por el paréntesis.
    if (desde < 0 && /^[^\p{L}\p{N}]*\(/u.test(t)) desde = i
    if (desde >= 0 && t.includes(')')) {
      salida.push([desde, i + 1])
      desde = -1
    }
  })
  return aTramos(indicesDe(salida, tokens.length))
}

/** Líneas con algo entre paréntesis a mitad que todavía no es coro: id → palabras. No incluye las enteras. */
export function apoyosSugeridos(lineas: readonly ElementoLetra[]): Map<string, TramoPalabras[]> {
  const salida = new Map<string, TramoPalabras[]>()
  for (const l of lineas) {
    if (l.tipo !== 'linea' || l.parte === 'coro') continue
    const tramos = entreParentesis(l.texto)
    const sugeridas = indicesDe(tramos, Infinity)
    if (sugeridas.length === 0 || sugeridas.length === tokenizarLinea(l.texto).length) continue
    const ya = palabrasDeCoro(l)
    if (sugeridas.some((i) => !ya.has(i))) salida.set(l.id, tramos)
  }
  return salida
}

/** Palabras de coro de una línea al escucharla: las marcadas o, con `sugerir`, lo que va entre paréntesis. */
export function coroAlEscuchar(linea: LineaApoyo, sugerir: boolean): number[] {
  const total = tokenizarLinea(linea.texto).length
  if (linea.parte === 'coro') return Array.from({ length: total }, (_, i) => i)
  const marcadas = [...palabrasDeCoro(linea)]
  return marcadas.length > 0 || !sugerir ? marcadas : indicesDe(entreParentesis(linea.texto), total)
}

const clave = (t: string): string => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') || t

/**
 * Lleva las marcas a un texto corregido: las palabras que siguen conservan la suya, y una cambiada o añadida
 * la hereda si sus dos vecinas eran de coro (o la única que tiene, en un extremo).
 */
export function trasladarApoyo(
  tramos: readonly TramoPalabras[] | undefined,
  antes: string,
  despues: string
): TramoPalabras[] | undefined {
  if (!tramos) return undefined
  const a = tokenizarLinea(antes)
  const b = tokenizarLinea(despues)
  const coro = new Set(indicesDe(tramos, a.length))
  if (a.length === b.length) return coro.size > 0 ? aTramos(coro) : undefined
  // Subsecuencia común más larga.
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i]![j] =
        clave(a[i]!) === clave(b[j]!)
          ? L[i + 1]![j + 1]! + 1
          : Math.max(L[i + 1]![j]!, L[i]![j + 1]!)
  const estado: (boolean | null)[] = b.map(() => null)
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (clave(a[i]!) === clave(b[j]!)) estado[j++] = coro.has(i++)
    else if (L[i + 1]![j]! >= L[i]![j + 1]!) i++
    else j++
  }
  const nuevas = estado.map((v, j) => {
    if (v !== null) return v
    const izquierda = estado.slice(0, j).findLast((x) => x !== null)
    const derecha = estado.slice(j + 1).find((x) => x !== null)
    return (izquierda ?? derecha ?? false) && (derecha ?? izquierda ?? false)
  })
  const salida = aTramos(nuevas.flatMap((v, j) => (v ? [j] : [])))
  return salida.length > 0 ? salida : undefined
}

/** La línea con otro texto y sus marcas de coro en su sitio. No toca tiempos ni palabras. */
export function conTexto<L extends ElementoLetra>(linea: L, texto: string): L {
  const { palabras_coro, ...resto } = linea
  const tramos = trasladarApoyo(palabras_coro, linea.texto, texto)
  return { ...resto, texto, ...(tramos ? { palabras_coro: tramos } : {}) } as L
}

/**
 * Palabras de una línea tal como se ven: las de coro llevan los paréntesis del coro si el texto no los trae.
 * El texto guardado no cambia.
 */
export function palabrasEnPantalla(linea: LineaApoyo): { texto: string; coro: boolean }[] {
  const tokens = tokenizarLinea(linea.texto)
  const coro = palabrasDeCoro(linea)
  const salida = tokens.map((texto, i) => ({ texto, coro: coro.has(i) }))
  for (const [a, b] of aTramos(coro)) {
    if (tokens.slice(a, b).join(' ').includes('(')) continue
    salida[a]!.texto = `(${salida[a]!.texto}`
    salida[b - 1]!.texto = `${salida[b - 1]!.texto})`
  }
  return salida
}

/** El texto con sus palabras de coro entre paréntesis; igual que el guardado si no tiene. */
export const textoConApoyo = (linea: LineaApoyo): string =>
  tienePalabrasDeCoro(linea)
    ? palabrasEnPantalla(linea)
        .map((p) => p.texto)
        .join(' ')
    : linea.texto
