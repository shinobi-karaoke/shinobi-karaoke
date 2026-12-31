import { conRequisitos, sinFuncion, type FuncionId } from '@shared/funciones'
import type { EstadoFuncionesIpc } from '@shared/ipc'
import { FN } from './textos'

/** Cuentas y textos de las funciones opcionales (docs/ux/13), sin React. */

export type AptitudIpc = EstadoFuncionesIpc['catalogo'][number]['aptitud']

/** «913 MB», «1,3 GB». */
export function tamano(bytes: number): string {
  if (bytes < 999.5e6) return `${String(Math.round(bytes / 1e6))} MB`
  if (bytes >= 99.5e9) return `${String(Math.round(bytes / 1e9))} GB`
  return `${(Math.round(bytes / 1e8) / 10).toFixed(1).replace('.', ',')} GB`
}

/** Memoria nominal: el sistema informa algo menos de lo que se compró. */
export const ramGb = (e: Pick<EstadoFuncionesIpc, 'ramBytes'>): number =>
  Math.max(1, Math.ceil(e.ramBytes / 2 ** 30))

export function textoAptitud(
  a: AptitudIpc,
  e: Pick<EstadoFuncionesIpc, 'ramBytes'>
): { tono: 'exito' | 'aviso' | 'error'; texto: string } {
  if (a === 'bien') return { tono: 'exito', texto: FN.bien }
  if (a === 'lento') return { tono: 'aviso', texto: FN.lento }
  if (a === 'justo') return { tono: 'aviso', texto: FN.justo }
  return { tono: 'error', texto: FN.noRecomendado(ramGb(e)) }
}

/** Marca o desmarca arrastrando lo que haga falta. */
export const alternar = (sel: readonly FuncionId[], id: FuncionId): FuncionId[] =>
  sel.includes(id) ? sinFuncion(sel, id) : conRequisitos([...sel, id])

/** Lo que pesa añadir `ids`: modelos que faltan y, si hacen falta, los componentes de IA. */
export function pesoDe(e: EstadoFuncionesIpc, ids: readonly FuncionId[]) {
  const faltan = conRequisitos(ids).filter((f) => !e.instaladas.includes(f))
  const modelos = faltan.reduce((a, f) => a + (e.catalogo.find((c) => c.id === f)?.bytes ?? 0), 0)
  const ia = faltan.length > 0 ? e.bytesIa : 0
  return { modelos, ia, total: modelos + ia }
}

export interface Resumen {
  modelos: number
  ia: number
  total: number
  espacio: number
  /** Bytes que faltan en el disco; 0 si cabe. */
  falta: number
  riesgo: boolean
}

/** Resumen de la bienvenida: descarga total, espacio y si el equipo puede no soportarlo. */
export function resumir(e: EstadoFuncionesIpc, sel: readonly FuncionId[]): Resumen {
  const p = pesoDe(e, sel)
  // `espacioIa` ya cuenta el modelo de separación.
  const extra = p.modelos - pesoDe(e, sel.includes('separar') ? ['separar'] : []).modelos
  const espacio = sel.length > 0 ? e.espacioIa + extra : e.espacioBasico
  return {
    modelos: p.modelos,
    ia: p.ia,
    total: e.bytesBasico + p.total,
    espacio,
    falta: Math.max(0, espacio - e.espacioLibre),
    riesgo: sel.some((f) => e.catalogo.find((c) => c.id === f)?.aptitud === 'no_recomendado')
  }
}
