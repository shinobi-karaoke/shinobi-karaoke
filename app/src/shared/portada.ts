import { z } from 'zod'
import { colorHex, ZOOM_FONDO_MAX } from './estilo'

/** Portada propia de una canción (ADR 0040). Las dos imágenes viven en `fondos/`, por su contenido. */

export const FORMATOS_PORTADA = ['cuadrada', 'panoramica'] as const
export type FormatoPortada = (typeof FORMATOS_PORTADA)[number]
/** Por debajo de esta proporción se propone la cuadrada. */
export const PROPORCION_CUADRADA = 1.35
/** Medidas de la imagen compuesta, 16:9. */
export const ANCHO_PORTADA = 960
export const ALTO_PORTADA = 540
/** Lado máximo de la imagen de partida que se guarda. */
export const LADO_ORIGINAL = 1600
export const MAX_BYTES_PORTADA = 8 * 1024 * 1024

const unidad = z.number().min(0).max(1)
export const ajustePortadaSchema = z.object({
  formato: z.enum(FORMATOS_PORTADA),
  /** Punto de la imagen que se conserva al recortar, 0..1. */
  x: unidad,
  y: unidad,
  zoom: z.number().min(1).max(ZOOM_FONDO_MAX),
  /** Lados de la cuadrada: la misma imagen desenfocada o un color. */
  fondo: z.union([z.literal('difuminado'), colorHex])
})
export type AjustePortada = z.infer<typeof ajustePortadaSchema>

const hash = z.string().regex(/^[0-9a-f]{64}$/)
export const portadaSchema = ajustePortadaSchema.extend({
  /** La compuesta, que es la que se ve. */
  imagen: hash,
  /** La de partida, para volver a ajustarla. */
  original: hash
})
export type Portada = z.infer<typeof portadaSchema>

export const jpegSchema = z
  .custom<Uint8Array>((b) => b instanceof Uint8Array)
  .refine((b) => b.length <= MAX_BYTES_PORTADA, 'La imagen es demasiado grande')
  .refine((b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, 'La imagen no es un JPEG')
/** Lo que manda la interfaz: las dos imágenes ya en JPEG. */
export const portadaNuevaSchema = z.strictObject({
  imagen: jpegSchema,
  original: jpegSchema,
  ajuste: ajustePortadaSchema
})
export interface PortadaNueva {
  imagen: Uint8Array
  original: Uint8Array
  ajuste: AjustePortada
}
