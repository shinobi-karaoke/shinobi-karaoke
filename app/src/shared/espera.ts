import { z } from 'zod'

/** Pantalla de espera: qué se muestra en los silencios largos y antes de la primera línea (ADR 0018 §2). */
export const esperaSchema = z.object({
  puntos: z.boolean(),
  barra: z.boolean(),
  cuenta: z.boolean(),
  primera_entrada: z.boolean(),
  umbral_ms: z.number().int().min(1000).max(60000),
  /** En un silencio muy largo la letra desaparece y queda solo el indicador. Ausente = sí. */
  ocultar_letra: z.boolean().optional()
})

export type Espera = z.infer<typeof esperaSchema>

/**
 * Comodín de un hueco concreto, guardado en la línea que viene después. Ausente = lo que diga la canción;
 * con valor, manda sobre las casillas y el umbral de la canción.
 */
export const ESPERAS_HUECO = ['ninguna', 'puntos', 'barra', 'cuenta'] as const
export type EsperaHueco = (typeof ESPERAS_HUECO)[number]

/** Un hueco más corto no admite comodín propio: no daría tiempo a verlo. */
export const HUECO_MINIMO_ESPERA_MS = 1000

/** Desde esta duración, la letra desaparece mientras dura el silencio. */
export const SILENCIO_SIN_LETRA_MS = 10_000

/**
 * Indicadores que salen en un hueco, o `null` si ninguno. `huecoMs` es `null` antes de la primera línea.
 */
export function esperaDelHueco(
  cfg: Espera,
  propia: EsperaHueco | undefined,
  huecoMs: number | null
): Espera | null {
  if (propia === 'ninguna') return null
  if (propia !== undefined) {
    if (huecoMs !== null && huecoMs < HUECO_MINIMO_ESPERA_MS) return null
    return {
      ...cfg,
      puntos: propia === 'puntos',
      barra: propia === 'barra',
      cuenta: propia === 'cuenta'
    }
  }
  if (!cfg.puntos && !cfg.barra && !cfg.cuenta) return null
  return (huecoMs === null ? cfg.primera_entrada : huecoMs >= cfg.umbral_ms) ? cfg : null
}

/** Comportamiento de 0.1.0: solo puntos, también en la primera entrada. */
export const ESPERA_LEGADA: Espera = {
  puntos: true,
  barra: false,
  cuenta: false,
  primera_entrada: true,
  umbral_ms: 4000
}

/** Duración de la cuenta atrás de 3-2-1. */
export const CUENTA_MS = 3000

/** Instante en que desaparece el título; antes de él no hay espera en la primera entrada. */
export const UMBRAL_PRIMERA_ENTRADA_MS = 4000
