import type { FuncionId } from './funciones'
import { IDIOMAS_VOZ, type IdiomaVoz } from './idioma'

/**
 * Plan de preparación de una canción (ADR 0047 §5): los pasos que hará la app según lo que se añade, lo
 * que se eligió y las funciones instaladas. «Añadir canción» lo enseña y la preparación lo ejecuta, así
 * que nunca se promete algo distinto de lo que ocurre. Pura.
 */

export type TipoCancion = 'voz' | 'instrumental' | 'video'
export type FuenteLetra = 'buscar' | 'pegar' | 'transcribir'
/** `null` = detectar automáticamente; `otro` = un idioma que las funciones de voz no admiten. */
export type IdiomaCancion = IdiomaVoz | 'otro' | null

export interface EleccionPreparacion {
  tipo: TipoCancion
  letra: FuenteLetra
  /** Con `buscar`: si no aparece, escribirla desde la voz. */
  transcribirSiFalta: boolean
  sincronizar: boolean
  idioma: IdiomaCancion
  /** Mezcla idiomas: la sincronía elige el idioma de cada línea. */
  mezclaIdiomas: boolean
}

export type PasoPlan =
  | { paso: 'separar' }
  | { paso: 'buscar_letra'; siFalta: 'transcribir' | 'pedir' }
  | { paso: 'usar_letra_pegada' }
  | { paso: 'transcribir' }
  | { paso: 'sincronizar'; porLinea: boolean }
  /** Sin sincronía automática: los tiempos que traiga la letra, aproximados o a mano. */
  | { paso: 'tiempos'; de: 'letra_encontrada' | 'transcripcion' | 'editor' }
  | { paso: 'revisar' }

export interface PlanPreparacion {
  pasos: PasoPlan[]
  /** Funciones que hacen falta para lo elegido y no están instaladas, en orden. */
  faltan: FuncionId[]
}

const admiteVoz = (idioma: IdiomaCancion): boolean =>
  idioma === null || (IDIOMAS_VOZ as readonly string[]).includes(idioma)

/** Qué se puede elegir en el formulario con este tipo de canción e idioma. */
export function opcionesDeVoz(
  tipo: TipoCancion,
  idioma: IdiomaCancion,
  instaladas: readonly FuncionId[]
): { transcribir: boolean; sincronizar: boolean } {
  const posible = tipo === 'voz' && admiteVoz(idioma)
  return {
    transcribir: posible && instaladas.includes('transcribir'),
    sincronizar: posible && instaladas.includes('sincronizar')
  }
}

export function planDePreparacion(
  e: EleccionPreparacion,
  instaladas: readonly FuncionId[]
): PlanPreparacion {
  if (e.tipo === 'video') return { pasos: [], faltan: [] }
  const conVoz = e.tipo === 'voz'
  const puede = opcionesDeVoz(e.tipo, e.idioma, instaladas)
  const pasos: PasoPlan[] = []
  const faltan: FuncionId[] = []

  if (conVoz) {
    pasos.push({ paso: 'separar' })
    if (!instaladas.includes('separar')) faltan.push('separar')
  }

  // Sin pista de voz o en otro idioma no hay nada que transcribir: se busca la letra.
  const letra = e.letra === 'transcribir' && !(conVoz && admiteVoz(e.idioma)) ? 'buscar' : e.letra
  if (letra === 'buscar')
    pasos.push({
      paso: 'buscar_letra',
      siFalta: e.transcribirSiFalta && puede.transcribir ? 'transcribir' : 'pedir'
    })
  else if (letra === 'pegar') pasos.push({ paso: 'usar_letra_pegada' })
  else {
    pasos.push({ paso: 'transcribir' })
    if (!instaladas.includes('transcribir')) faltan.push('transcribir')
  }

  if (e.sincronizar && puede.sincronizar)
    pasos.push({ paso: 'sincronizar', porLinea: e.mezclaIdiomas })
  else
    pasos.push({
      paso: 'tiempos',
      de: letra === 'buscar' ? 'letra_encontrada' : letra === 'pegar' ? 'editor' : 'transcripcion'
    })
  pasos.push({ paso: 'revisar' })
  return { pasos, faltan }
}
