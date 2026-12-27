import { z } from 'zod'

/** Lo cantado (ADR 0044), de lo más antiguo a lo más reciente. */
export const MAX_HISTORIAL = 2000
/** Lo que tiene que sonar para contar como cantada; una más corta cuenta al terminar. */
export const CANTADA_MS = 30_000

export const entradaHistorialSchema = z.object({
  cancion: z.string().min(1).max(200),
  fecha: z.iso.datetime(),
  canta: z.string().max(40).optional()
})
export type EntradaHistorial = z.infer<typeof entradaHistorialSchema>
export const historialSchema = z.array(entradaHistorialSchema)
export const archivoHistorialSchema = z.object({ esquema: z.literal(1), entradas: historialSchema })

export interface ResumenHistorial {
  cancion: string
  veces: number
  /** La última vez. */
  fecha: string
  canta?: string
}

/** Una línea por canción, primero la cantada más recientemente. */
export function resumirHistorial(entradas: readonly EntradaHistorial[]): ResumenHistorial[] {
  const r = new Map<string, ResumenHistorial>()
  for (const e of [...entradas].reverse()) {
    const previa = r.get(e.cancion)
    if (previa) previa.veces++
    else
      r.set(e.cancion, {
        cancion: e.cancion,
        veces: 1,
        fecha: e.fecha,
        ...(e.canta ? { canta: e.canta } : {})
      })
  }
  return [...r.values()]
}
