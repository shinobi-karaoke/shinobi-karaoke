import type { z } from 'zod'
import type { RegistroApp } from '../registro'
import { leerJson, sistemaReal } from './jsonAtomico'

/**
 * Lee un archivo propio con `esquema: 1`. Uno de un esquema más nuevo se respeta (`soloLectura`); uno
 * ilegible, también desde `.bak`, se aparta como `.danado`. `datos` es `null` si no hay nada que leer.
 */
export async function leerVersionado<T>(
  ruta: string,
  esquema: z.ZodType<T>,
  registro: RegistroApp,
  modulo: string
): Promise<{ datos: T | null; soloLectura: boolean }> {
  const rutas = [ruta, `${ruta}.bak`]
  const hay = await Promise.all(rutas.map((r) => sistemaReal.existe(r)))
  if (!hay.includes(true)) return { datos: null, soloLectura: false }
  // Antes de leer: un archivo más nuevo no puede recuperarse de un `.bak` antiguo, que lo pisaría.
  for (const r of rutas) {
    const crudo: unknown = await sistemaReal
      .leer(r)
      .then((t) => JSON.parse(t) as unknown)
      .catch(() => null)
    if (typeof crudo !== 'object' || crudo === null) continue
    const version = (crudo as { esquema?: unknown }).esquema
    if (typeof version === 'number' && version > 1) {
      registro.escribir('aviso', modulo, 'archivo de un esquema más nuevo; solo lectura')
      return { datos: null, soloLectura: true }
    }
    break
  }
  const r = await leerJson(ruta, (json) => esquema.parse(json))
  if (r.ok) return { datos: r.datos, soloLectura: false }
  registro.escribir('error', modulo, `archivo inválido (${r.motivo}); se aparta`)
  await sistemaReal.borrar(`${ruta}.danado`).catch(() => undefined)
  await sistemaReal.renombrar(ruta, `${ruta}.danado`).catch(() => undefined)
  return { datos: null, soloLectura: false }
}
