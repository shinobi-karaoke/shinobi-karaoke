import type { Config } from './config'
import type { Manifiesto, PerfilHardware, Plataforma } from './manifiesto'

/**
 * Catálogo de funciones opcionales (ADR 0047): qué necesita cada una, cuánto pesa y si el equipo la
 * soporta. Es la única fuente para la configuración inicial, Ajustes, Novedades y «Añadir canción».
 * Puro: ni disco ni red.
 */

export const FUNCIONES = ['separar', 'sincronizar', 'transcribir'] as const
export type FuncionId = (typeof FUNCIONES)[number]

/** Funciones que hay que tener antes. Sincronizar y transcribir escuchan la voz ya separada. */
const REQUIERE: Record<FuncionId, readonly FuncionId[]> = {
  separar: [],
  sincronizar: ['separar'],
  transcribir: ['separar']
}

/** Funciones que esta versión ya sabe ejecutar: las demás no se ofrecen ni se descargan. */
export const FUNCIONES_LISTAS: readonly FuncionId[] = FUNCIONES

const enOrden = (ids: Iterable<FuncionId>): FuncionId[] => {
  const s = new Set(ids)
  return FUNCIONES.filter((f) => s.has(f))
}

/** La selección con todo lo que necesita, sin repetir y en el orden del catálogo. */
export function conRequisitos(ids: readonly FuncionId[]): FuncionId[] {
  return enOrden(ids.flatMap((f) => [...REQUIERE[f], f]))
}

/** La selección sin `id` ni lo que dependía de ella (al desmarcar una casilla). */
export function sinFuncion(ids: readonly FuncionId[], id: FuncionId): FuncionId[] {
  return enOrden(ids.filter((f) => f !== id && !REQUIERE[f].includes(id)))
}

/**
 * Funciones instaladas y utilizables. Una instalación anterior a esta versión no guarda `nivel`: se lee
 * como `ia` y conserva la separación sin descargar nada (ADR 0047 §4).
 */
export function funcionesInstaladas(
  c: Pick<Config, 'instalacion' | 'separacion' | 'funciones'>
): FuncionId[] {
  if (c.instalacion.estado !== 'completa' || c.instalacion.nivel !== 'ia') return []
  return enOrden([
    ...(c.separacion.modelos_descargados.length > 0 ? (['separar'] as const) : []),
    ...c.funciones.modelos.filter((f) => f !== 'separar')
  ])
}

/**
 * ¿Se puede encolar una separación? Una instalación anterior (`elegidas: null`) conserva el camino de
 * siempre, que vuelve a bajar el modelo si falta. Quien no eligió la función nunca la descarga sin querer.
 */
export function puedeSeparar(c: Pick<Config, 'instalacion' | 'separacion' | 'funciones'>): boolean {
  if (c.instalacion.nivel !== 'ia') return false
  return c.funciones.elegidas === null || funcionesInstaladas(c).includes('separar')
}

const bytesSeparacion = (m: Manifiesto): number => {
  const modelo = m.modelos.find((x) => x.id === 'calidad')
  return modelo ? modelo.bytes + modelo.extra.reduce((a, e) => a + e.bytes, 0) : 0
}

/** Bytes del modelo de una función; `null` si el manifiesto no lo trae. */
export function bytesModeloFuncion(m: Manifiesto, id: FuncionId): number | null {
  if (id === 'separar') return bytesSeparacion(m)
  const f = m.modelos_funciones.find((x) => x.funcion === id)
  return f ? f.archivos.reduce((a, x) => a + x.bytes, 0) : null
}

export interface DescargaPrevista {
  /** Python y motor básico; 0 si ya está instalado. */
  basico: number
  /** Componentes de IA, una sola vez para todas las funciones; 0 si no hacen falta o ya están. */
  ia: number
  /** Modelos de las funciones que faltan. */
  modelos: number
  total: number
}

/** Lo que hay que descargar para pasar de lo instalado a `elegidas`. `null`: plataforma sin manifiesto. */
export function descargaPrevista(
  m: Manifiesto,
  plataforma: Plataforma,
  perfil: PerfilHardware,
  elegidas: readonly FuncionId[],
  instalado: { basico: boolean; ia: boolean; funciones: readonly FuncionId[] }
): DescargaPrevista | null {
  const completo = m.runtime[plataforma]?.[perfil]
  const motor = m.basico[plataforma]
  if (!completo || !motor) return null
  const pedidas = conRequisitos(elegidas)
  const basico = instalado.basico
    ? 0
    : (m.python.bytes_descarga[plataforma] ?? 0) + motor.bytes_descarga
  // Los requisitos completos incluyen el motor básico: solo cuenta la diferencia.
  const ia =
    pedidas.length > 0 && !instalado.ia
      ? Math.max(0, completo.bytes_descarga - motor.bytes_descarga)
      : 0
  const modelos = pedidas
    .filter((f) => !instalado.funciones.includes(f))
    .reduce((a, f) => a + (bytesModeloFuncion(m, f) ?? 0), 0)
  return { basico, ia, modelos, total: basico + ia + modelos }
}

/** Espacio libre necesario durante la instalación (la caché temporal ocupa más que lo instalado). */
export function espacioNecesario(
  m: Manifiesto,
  plataforma: Plataforma,
  perfil: PerfilHardware,
  elegidas: readonly FuncionId[]
): number | null {
  const completo = m.runtime[plataforma]?.[perfil]
  const motor = m.basico[plataforma]
  if (!completo || !motor) return null
  const pedidas = conRequisitos(elegidas)
  if (pedidas.length === 0) return motor.espacio_requerido
  // `espacio_requerido` del perfil completo ya cuenta el modelo de separación.
  return pedidas
    .filter((f) => f !== 'separar')
    .reduce((a, f) => a + (bytesModeloFuncion(m, f) ?? 0), completo.espacio_requerido)
}

/** 8 GB nominales: el sistema informa algo menos por la memoria reservada. */
export const RAM_MINIMA_BYTES = 7e9
export const RAM_HOLGADA_BYTES = 11e9

/**
 * Si el equipo soporta una función (umbrales provisionales, ADR 0047 §3):
 * `bien`, `lento` (sin tarjeta NVIDIA), `justo` (poca memoria) o `no_recomendado`. Nunca impide elegirla.
 */
export type Aptitud = 'bien' | 'lento' | 'justo' | 'no_recomendado'

export function aptitud(
  id: FuncionId,
  equipo: { ramBytes: number; perfil: PerfilHardware }
): Aptitud {
  if (equipo.ramBytes < RAM_MINIMA_BYTES) return 'no_recomendado'
  if (equipo.perfil === 'cuda') return 'bien'
  if (equipo.ramBytes < RAM_HOLGADA_BYTES) return 'justo'
  return id === 'separar' ? 'lento' : 'bien'
}
