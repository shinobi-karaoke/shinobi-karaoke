import { z } from 'zod'

/*
 * Letra en pantalla: cuántas líneas se ven a la vez y cómo cambian (ADR 0022 §1). Sin E/S.
 * Lectura tolerante por campo (como `editor.paneles`): un valor fuera de rango cae a su valor por
 * defecto y no deja la canción ni el tema como dañados.
 */

export const LINEAS_MIN = 2
export const LINEAS_MAX = 7
export const PASADAS_MAX = 2
export const TRANSICIONES_PANTALLA = [
  'desplazamiento',
  'estrofa',
  'mitades',
  'cascada',
  'corriente'
] as const
export type TransicionPantalla = (typeof TRANSICIONES_PANTALLA)[number]

/** Las de antes del 2026-12-27 que se retiraron, y la que ocupa su lugar (ADR 0022, revisión). */
const RETIRADAS: Record<string, TransicionPantalla> = {
  fundido: 'desplazamiento',
  ninguna: 'estrofa'
}
const transicionSchema = z.preprocess(
  (v) => (typeof v === 'string' && Object.hasOwn(RETIRADAS, v) ? RETIRADAS[v] : v),
  z.enum(TRANSICIONES_PANTALLA)
)

export const ZONAS_PANTALLA = ['por_parte', 'una'] as const
export type ZonasPantalla = (typeof ZONAS_PANTALLA)[number]

export interface Pantalla {
  lineas: number
  /** Lo ELEGIDO; el efectivo es `pasadasEfectivas`. */
  pasadas: number
  transicion: TransicionPantalla
  /** Zonas por parte (ADR 0029 §4 bis); ausente = `ZONAS_PREDETERMINADAS`. Solo actúa con reparto. */
  zonas?: ZonasPantalla
}

/** Valor de `zonas` cuando falta. */
export const ZONAS_PREDETERMINADAS: ZonasPantalla = 'por_parte'

/** `zonas` efectivo (ausente = `"por_parte"`). */
export function zonasEfectivas(p: Pick<Pantalla, 'zonas'>): ZonasPantalla {
  return p.zonas ?? ZONAS_PREDETERMINADAS
}

/** Predeterminado nuevo: también lo que se lee de un estilo sin `pantalla` (ADR 0022 §1). */
export const PANTALLA_PREDETERMINADA: Pantalla = {
  lineas: 5,
  pasadas: 1,
  transicion: 'desplazamiento'
}

export const pantallaSchema = z.object({
  lineas: z.number().int().min(LINEAS_MIN).max(LINEAS_MAX).catch(PANTALLA_PREDETERMINADA.lineas),
  pasadas: z.number().int().min(0).max(PASADAS_MAX).catch(PANTALLA_PREDETERMINADA.pasadas),
  transicion: transicionSchema.catch(PANTALLA_PREDETERMINADA.transicion),
  zonas: z.enum(ZONAS_PANTALLA).optional().catch(undefined)
})

/** Escritura estricta (IPC): un valor fuera de rango se rechaza. */
export const pantallaEstrictaSchema = z.strictObject({
  lineas: z.number().int().min(LINEAS_MIN).max(LINEAS_MAX),
  pasadas: z.number().int().min(0).max(PASADAS_MAX),
  transicion: transicionSchema,
  zonas: z.enum(ZONAS_PANTALLA).optional()
})

/** Máximo de pasadas que admite el número de líneas: 0 con 2–3, 1 con 4–5 y 2 con 6–7. */
export function pasadasMaximas(lineas: number): number {
  return Math.min(PASADAS_MAX, Math.max(0, Math.floor((lineas - 2) / 2)))
}

/** Pasadas que se muestran de verdad: `mín(pasadas, máximo de lineas)`. */
export function pasadasEfectivas(p: Pantalla): number {
  return Math.min(p.pasadas, pasadasMaximas(p.lineas))
}

/** «Estrofa quieta» y «por mitades»: las líneas tienen un sitio fijo. */
export const esPorPaginas = (t: TransicionPantalla): boolean => t === 'estrofa' || t === 'mitades'
/** «Por mitades»: líneas de cada mitad. */
export const lineasPorMitad = (p: Pick<Pantalla, 'lineas'>): number =>
  Math.max(1, Math.floor(p.lineas / 2))
export const LINEAS_MITADES = 6

export const DURACION_CAMBIO_MS: Record<TransicionPantalla, number> = {
  desplazamiento: 650,
  estrofa: 650,
  mitades: 650,
  cascada: 800,
  corriente: 650
}
/** El cambio empieza antes de que toque cantar, y puede pisar el final de la línea anterior. */
export const ANTICIPO_CAMBIO_MS = 450
export const SOLAPE_CAMBIO_MS = 120
/** «Cascada»: lo que se retrasa cada línea respecto a la de arriba, como fracción del cambio. */
export const RETRASO_CASCADA = 0.09
/** Lo que tarda la luz en pasar de una línea a otra en «Estrofa quieta» y «Corriente». */
export const LUZ_MS = 500
/** Las opacidades de las zonas no se alargan con el cambio. */
export const NIVELES_ZONA_MS = 350
export const RETIRADA_MS = 2000
export const FUNDIDO_RETIRADA_MS = 400
export const APARICION_BLOQUE_MS = 250
export const MINIMO_ANIMADO_MS = 120
export const FRACCION_ENTRADA = 0.6

// Zonas por parte (ADR 0029 §4 bis; valores de la spec 07 y del sistema visual, confirmados en 0171 §4).
/** Área de las zonas: del 12 % al 86 % del alto de la pantalla. */
export const ZONAS_AREA_INICIO = 0.12
export const ZONAS_AREA_FIN = 0.86
/** Separación entre zonas, en múltiplos de `S` (el tamaño de letra). */
export const ZONAS_SEPARACION_S = 0.3
/** Alto de la zona del coro respecto al de una zona de cantante. */
export const ZONA_CORO_FRACCION_ALTO = 0.5
/** Líneas visibles por zona (valor fijo; no se reparte `pantalla.lineas`). */
export const ZONA_LINEAS_CANTANTE = 2
export const ZONA_LINEAS_CORO = 1
/** Escala de la segunda línea de una zona. */
export const ZONA_ESCALA_SIGUIENTE = 0.7
/** Mínimos de `S_zona` en múltiplos de `S`: cantantes y coro. */
export const ZONA_ESCALA_MIN = 0.75
export const ZONA_CORO_ESCALA_MIN = 0.5
/** Opacidad de una zona en la que no suena nada (0.2.3.1: 0,35; antes, 0,55). */
export const ZONA_OPACIDAD_INACTIVA = 0.35
/** Opacidad de la línea anunciada: la que entra en los próximos `ZONA_ANTICIPACION_MS` (propuesta 040). */
export const ZONA_OPACIDAD_ANUNCIADA = 0.65
export const ZONA_ANTICIPACION_MS = 2000
