import { z } from 'zod'

import { ESPERA_LEGADA, esperaSchema, type Espera } from './espera'
import { FUENTE_PREDETERMINADA, familiaValida } from './fuentes'
import { PANTALLA_PREDETERMINADA, pantallaSchema, type Pantalla } from './pantalla'

export const colorHex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Usa el formato #RRGGBB')

export const paradaSchema = z.object({
  color: colorHex,
  posicion: z.number().min(0).max(1)
})

// Estricto: un sólido no admite `movimiento` (ni otros campos del degradado).
const fondoSolido = z.strictObject({
  tipo: z.literal('solido'),
  color: colorHex
})

export const PERIODO_MIN_S = 10
export const PERIODO_MAX_S = 120
/** Radio de la órbita del centro del degradado, como fracción del lado (ADR 0018 §1). */
export const AMPLITUD_ORBITA = 0.1

const unidad = z.number().min(0).max(1)

const fondoDegradado = z
  .object({
    tipo: z.literal('degradado'),
    forma: z.enum(['lineal', 'radial', 'conico']).optional(),
    centro: z.object({ x: unidad, y: unidad }).optional(),
    movimiento: z
      .object({
        periodo_s: z.number().int().min(PERIODO_MIN_S).max(PERIODO_MAX_S),
        sentido: z.enum(['horario', 'antihorario'])
      })
      .nullable()
      .optional(),
    angulo_grados: z.number().int().min(0).max(359),
    paradas: z.array(paradaSchema).min(2).max(4)
  })
  .refine(
    ({ paradas }) =>
      paradas.every((parada, i) => parada.posicion >= (paradas[i - 1]?.posicion ?? 0)),
    { message: 'Las paradas del degradado deben ir en orden de posición', path: ['paradas'] }
  )

export const fondoSchema = z.discriminatedUnion('tipo', [fondoSolido, fondoDegradado])

/** Lo más que se oscurece un medio de fondo; más allá ya no se distingue. */
export const OSCURECER_MAX = 0.8
export const OSCURECER_PREDETERMINADO = 0.4
export const ZOOM_FONDO_MAX = 4

/**
 * Imagen o video de fondo (ADR 0036 §1), delante de `fondo`. El archivo vive en `fondos/` y `id` es el
 * hash de su contenido. `x` e `y` son el punto del medio que se centra; `fps` y `duracion_ms`, del video.
 */
export const fondoMedioSchema = z
  .object({
    id: z.string().regex(/^[0-9a-f]{64}$/),
    tipo: z.enum(['imagen', 'video']),
    ajuste: z.enum(['llenar', 'ajustar']),
    x: unidad,
    y: unidad,
    zoom: z.number().min(1).max(ZOOM_FONDO_MAX),
    oscurecer: z.number().min(0).max(OSCURECER_MAX),
    fps: z.number().positive().max(30).optional(),
    duracion_ms: z.number().int().positive().optional()
  })
  .refine((m) => m.tipo === 'imagen' || (m.fps !== undefined && m.duracion_ms !== undefined), {
    message: 'Un video de fondo necesita sus FPS y su duración'
  })
export type FondoMedio = z.infer<typeof fondoMedioSchema>

/**
 * Instante del video (en segundos) que toca en `tAudioMs`: se repite si es más corto que la canción y
 * apunta al centro del fotograma, para que el redondeo nunca caiga en el de al lado.
 */
export function instanteDeFondo(
  medio: Required<Pick<FondoMedio, 'fps' | 'duracion_ms'>>,
  tAudioMs: number
): number {
  const total = Math.max(1, Math.round((medio.duracion_ms * medio.fps) / 1000))
  const n = Math.floor((Math.max(0, tAudioMs) * medio.fps) / 1000 + 1e-6) % total
  return (n + 0.5) / medio.fps
}

export const fuenteLetraSchema = z.object({
  // Una familia incluida desconocida cae a la predeterminada (ADR 0006).
  familia: z.string().transform(familiaValida),
  // "sistema" está reservado: el validador lo rechaza en el MVP.
  origen: z.literal('incluida')
})

export const CONTORNOS = ['fino', 'grueso'] as const
export const LECTURA_MAX = 0.9

/**
 * Colores de las partes (ADR 0029 §4): cinco ranuras opcionales, cada una tolerante (un color inválido
 * se lee como ausente = su predeterminado). El Cantante 1 es siempre `color_resaltado`, así que una clave
 * `c1` (la reserva de 0.2.2 la admitía) se ignora. `normalizarEstilo` no rellena los predeterminados.
 */
const colorParte = colorHex.optional().catch(undefined)
export const coloresPartesSchema = z.object({
  c2: colorParte,
  c3: colorParte,
  c4: colorParte,
  todos: colorParte,
  coro: colorParte
})

export const estiloSchema = z.object({
  version: z.literal(1),
  fondo: fondoSchema,
  /** Tolerante: si no se entiende, se ve `fondo`. */
  fondo_medio: fondoMedioSchema.optional().catch(undefined),
  /** Cuánto se oscurece el color o degradado; ausente = `oscurecerDe`. El medio tiene el suyo. */
  oscurecer: z.number().min(0).max(OSCURECER_MAX).optional().catch(undefined),
  letra: z.object({
    fuente: fuenteLetraSchema,
    color: colorHex,
    color_resaltado: colorHex,
    colores_partes: coloresPartesSchema.optional().catch(undefined),
    /** Subrayado de lo ya cantado (ADR 0022 §5); ausente = apagado. Sin reemplazo por canción. */
    subrayar_cantado: z.boolean().optional().catch(undefined),
    /** Borde de la letra (ADR 0022, revisión 2026-12-26); ausente = solo la sombra. */
    contorno: z.enum(CONTORNOS).optional().catch(undefined),
    /** Opacidad del fondo oscuro tras cada línea; ausente = sin fondo. */
    lectura: z.number().min(0.1).max(LECTURA_MAX).optional().catch(undefined)
  }),
  espera: esperaSchema.optional(),
  /** Letra en pantalla (ADR 0022 §1); ausente = `PANTALLA_PREDETERMINADA`. */
  pantalla: pantallaSchema.optional().catch(undefined)
})

export type Estilo = z.infer<typeof estiloSchema>
export type Fondo = z.infer<typeof fondoSchema>

type FondoDegradado = Extract<Fondo, { tipo: 'degradado' }>
type FondoNormalizado =
  | Extract<Fondo, { tipo: 'solido' }>
  | (FondoDegradado & Required<Pick<FondoDegradado, 'forma' | 'centro' | 'movimiento'>>)

export type EstiloNormalizado = Omit<Estilo, 'fondo' | 'espera' | 'pantalla'> & {
  fondo: FondoNormalizado
  espera: Espera
  pantalla: Pantalla
}

/** Rellena los campos opcionales con sus valores por defecto. Pura; no usar para escribir. */
export function normalizarEstilo(estilo: Estilo): EstiloNormalizado {
  const copia = structuredClone(estilo)
  const fondo: FondoNormalizado =
    copia.fondo.tipo === 'solido'
      ? copia.fondo
      : {
          ...copia.fondo,
          forma: copia.fondo.forma ?? 'lineal',
          centro: copia.fondo.centro ?? { x: 0.5, y: 0.5 },
          movimiento: copia.fondo.movimiento ?? null
        }
  return {
    ...copia,
    fondo,
    espera: copia.espera ?? { ...ESPERA_LEGADA },
    pantalla: copia.pantalla ?? { ...PANTALLA_PREDETERMINADA }
  }
}

const canales = (hex: string): number[] =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))

/** Sin elegirlo, el color se oscurece solo con letra clara: con letra oscura se leería peor. */
export function oscurecerDe(estilo: Pick<Estilo, 'oscurecer' | 'letra'>): number {
  if (estilo.oscurecer !== undefined) return estilo.oscurecer
  const [r, g, b] = canales(estilo.letra.color) as [number, number, number]
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? OSCURECER_PREDETERMINADO : 0
}

/** El color o degradado tal como se ve, ya oscurecido (ADR 0036, revisión 2026-12-27). */
export function fondoVisible(estilo: Pick<Estilo, 'fondo' | 'oscurecer' | 'letra'>): Fondo {
  const { fondo } = estilo
  const queda = 1 - oscurecerDe(estilo)
  if (queda === 1) return fondo
  const oscuro = (hex: string): string =>
    '#' +
    canales(hex)
      .map((c) =>
        Math.round(c * queda)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
      .toUpperCase()
  return fondo.tipo === 'solido'
    ? { ...fondo, color: oscuro(fondo.color) }
    : { ...fondo, paradas: fondo.paradas.map((p) => ({ ...p, color: oscuro(p.color) })) }
}

/**
 * Subrayado que se ve: el del estilo o la preferencia de este equipo (ADR 0022 §5). La exportación
 * no la usa: solo cuenta lo que diga el estilo.
 */
export function conSubrayadoDelEquipo(estilo: Estilo, preferencia: boolean): Estilo {
  if (!preferencia || estilo.letra.subrayar_cantado) return estilo
  return { ...estilo, letra: { ...estilo.letra, subrayar_cantado: true } }
}

/** Estilo de karaoke predeterminado (ux/sistema-visual.md §8). */
export const ESTILO_PREDETERMINADO: Estilo = {
  version: 1,
  fondo: {
    tipo: 'degradado',
    angulo_grados: 135,
    paradas: [
      { color: '#1B1033', posicion: 0 },
      { color: '#5A1E6E', posicion: 1 }
    ]
  },
  letra: {
    fuente: { familia: FUENTE_PREDETERMINADA, origen: 'incluida' },
    color: '#FFFFFF',
    color_resaltado: '#FFD400'
  }
}

/** Copia profunda del estilo predeterminado (para no compartir referencias). */
export function estiloPredeterminado(): Estilo {
  return structuredClone(ESTILO_PREDETERMINADO)
}
