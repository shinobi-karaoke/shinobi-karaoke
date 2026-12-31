import { tokenizarLinea } from '../apoyo'
import {
  chocan,
  finEfectivo,
  validarInvariantesLetra,
  type ElementoLetra,
  type HuecoVoz,
  type Letra,
  type PropuestaVoz
} from '../letra'
import { normalizarReparto } from '../reparto'
import { encajarPalabras } from '../sincronia'

/*
 * Completar la letra con lo que se oye (propuesta 068, ADR 0049). Los tramos cantados sin letra los deja la
 * sincronía en `letra.voz_sin_letra`, en tiempo de audio. Puro: nada de esto toca las líneas que ya hay.
 */

/** Con menos que esto sin cubrir, un tramo ya no se señala. */
const RESTO_MINIMO_MS = 800
/** Aire que se descuenta alrededor de cada línea. */
const MARGEN_MS = 200

/** Tramos que siguen sin letra: los que una línea ya cubre (añadida, movida o alargada) dejan de contar. */
export function huecosVigentes(letra: Letra, duracionMs: number): HuecoVoz[] {
  if (!letra.voz_sin_letra) return []
  const cubiertos = letra.lineas.flatMap((l): [number, number][] => {
    if (l.tipo !== 'linea' || l.inicio_ms === null) return []
    const fin = finEfectivo(letra, l.id, duracionMs)
    return fin === null
      ? []
      : [[l.inicio_ms + letra.offset_ms - MARGEN_MS, fin + letra.offset_ms + MARGEN_MS]]
  })
  cubiertos.sort((a, b) => a[0] - b[0])
  return letra.voz_sin_letra.filter((h) => {
    let libre = 0
    let t = h.desde_ms
    for (const [a, b] of cubiertos) {
      if (a > t) libre += Math.max(0, Math.min(a, h.hasta_ms) - t)
      t = Math.max(t, b)
      if (t >= h.hasta_ms) break
    }
    libre += Math.max(0, h.hasta_ms - t)
    return libre >= RESTO_MINIMO_MS
  })
}

function conHuecos(letra: Letra, huecos: HuecoVoz[]): Letra {
  const resto = { ...letra }
  delete resto.voz_sin_letra
  return huecos.length > 0 ? { ...resto, voz_sin_letra: huecos } : resto
}

/** Anota lo oído en cada tramo; los que no están en el mapa no cambian. */
export function ponerPropuestas(
  letra: Letra,
  porTramo: ReadonlyMap<number, PropuestaVoz[]>
): Letra {
  return conHuecos(
    letra,
    (letra.voz_sin_letra ?? []).map((h) => {
      const propuestas = porTramo.get(h.desde_ms)
      return propuestas ? { ...h, propuestas } : h
    })
  )
}

/** Quita una propuesta (y el tramo, si era la última) o el tramo entero. */
export function descartarHueco(letra: Letra, desdeMs: number, indice?: number): Letra {
  return conHuecos(
    letra,
    (letra.voz_sin_letra ?? []).flatMap((h) => {
      if (h.desde_ms !== desdeMs) return [h]
      if (indice === undefined || !h.propuestas) return []
      const quedan = h.propuestas.filter((_, i) => i !== indice)
      return quedan.length > 0 ? [{ ...h, propuestas: quedan }] : []
    })
  )
}

export interface Aceptacion {
  desdeMs: number
  indice: number
  texto: string
  coro: boolean
  idNuevo: string
  duracionMs: number
}

/** `letra: null`: no cabe entre las líneas de al lado sin moverlas. */
export function aceptarPropuesta(letra: Letra, a: Aceptacion): { letra: Letra | null } {
  const hueco = letra.voz_sin_letra?.find((h) => h.desde_ms === a.desdeMs)
  const p = hueco?.propuestas?.[a.indice]
  const texto = tokenizarLinea(a.texto).join(' ')
  if (!p || texto === '' || letra.lineas.some((l) => l.id === a.idNuevo)) return { letra: null }
  const { offset_ms } = letra
  const inicioOido = Math.max(0, p.inicio_ms - offset_ms)

  const siguiente = letra.lineas.findIndex((l) => l.inicio_ms !== null && l.inicio_ms > inicioOido)
  const sitio = siguiente === -1 ? letra.lineas.length : siguiente
  const nueva: ElementoLetra = {
    id: a.idNuevo,
    tipo: 'linea',
    texto,
    inicio_ms: null,
    fin_ms: null,
    palabras: null,
    ...(a.coro ? { parte: 'coro' as const } : {})
  }
  // Cede el sitio a lo que ya hay: empieza tras la anterior con la que choca y acaba antes de la siguiente.
  let desde = 0
  for (const l of letra.lineas.slice(0, sitio)) {
    if (l.inicio_ms === null) continue
    desde = Math.max(desde, l.inicio_ms + 1)
    if (l.fin_ms !== null && chocan(l, nueva, letra)) desde = Math.max(desde, l.fin_ms)
  }
  const tope = letra.lineas
    .slice(sitio)
    .find((l) => l.inicio_ms !== null && chocan(nueva, l, letra))?.inicio_ms
  const inicio = Math.max(inicioOido, desde)
  const fin = Math.min(
    Math.max(p.fin_ms - offset_ms, inicio + 1),
    tope ?? Infinity,
    Math.max(1, a.duracionMs - offset_ms)
  )
  const posterior = letra.lineas[siguiente]?.inicio_ms
  if (fin - inicio < 100 || (posterior != null && inicio >= posterior)) return { letra: null }
  nueva.inicio_ms = inicio
  nueva.fin_ms = fin
  nueva.origen_fin = 'alineacion'
  nueva.alineacion = { confianza: p.confianza }
  const tokens = tokenizarLinea(texto)
  // Corregir una palabra no cambia cuándo se canta; con otro número de palabras ya no se sabe.
  const palabras = p.palabras.some(Boolean)
    ? encajarPalabras(
        tokens,
        p.palabras.map((t) => t && { ...t, confianza: p.confianza }),
        offset_ms,
        inicio,
        fin
      )
    : null
  if (palabras) {
    nueva.palabras = palabras
    nueva.origen_palabras = 'auto'
  }
  const lineas = [...letra.lineas.slice(0, sitio), nueva, ...letra.lineas.slice(sitio)]
  if (validarInvariantesLetra(lineas, letra).length > 0) return { letra: null }
  return {
    letra: normalizarReparto(descartarHueco({ ...letra, lineas }, a.desdeMs, a.indice))
  }
}
