import { open, readFile, rename, rm, stat, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { medioElegidoSchema, type Cancion, type Catalogo, type FondoMedio } from '../../shared'
import { archivoDeMedio } from '../fondos/servicio'
import { escribirJsonAtomico } from '../persistencia'
import type { PuertosCopias } from './contexto'
import type { ArchivoManifiesto, FondoManifiesto } from './formato'
import type { EscritorZip } from './zip'

/** Imágenes y videos de fondo en paquetes y copias (ADR 0036 §8). */

export const dirFondos = (p: Pick<PuertosCopias, 'dirBiblioteca'>): string =>
  join(dirname(p.dirBiblioteca), 'fondos')

export interface FondoPlan {
  medio: Pick<FondoMedio, 'id' | 'tipo' | 'fps' | 'duracion_ms'>
  ruta: string
  bytes: number
}

/** Medios que usan esas canciones y temas y que están en disco. Un paquete sin audio lleva solo imágenes. */
export async function planificarFondos(
  p: Pick<PuertosCopias, 'dirBiblioteca'>,
  canciones: readonly Cancion[],
  temas: Catalogo | null,
  conAudio: boolean
): Promise<FondoPlan[]> {
  const usados = new Map<string, FondoPlan['medio']>()
  for (const { portada } of canciones) {
    if (!portada) continue
    for (const id of [portada.imagen, portada.original]) usados.set(id, { id, tipo: 'imagen' })
  }
  for (const { estilo } of [...canciones, ...(temas?.temas ?? [])]) {
    if (estilo.fondo_medio) usados.set(estilo.fondo_medio.id, estilo.fondo_medio)
  }
  const plan: FondoPlan[] = []
  for (const medio of usados.values()) {
    if (medio.tipo === 'video' && !conAudio) continue
    const ruta = join(dirFondos(p), archivoDeMedio(medio))
    const s = await stat(ruta).catch(() => null)
    if (s?.isFile()) plan.push({ medio, ruta, bytes: s.size })
  }
  return plan
}

export async function escribirFondos(
  escritor: EscritorZip,
  plan: readonly FondoPlan[]
): Promise<FondoManifiesto[]> {
  const escritos: FondoManifiesto[] = []
  for (const { medio, ruta } of plan) {
    // Un fondo borrado entretanto no impide guardar las canciones: se verán con su color.
    const archivo = await open(ruta, 'r').catch(() => null)
    if (!archivo) continue
    try {
      const nombre = `fondos/${archivoDeMedio(medio)}`
      const hecho = await escritor.anadirArchivo(nombre, archivo)
      const { fps, duracion_ms } = medio
      escritos.push({ ruta: nombre, ...hecho, ...(fps && duracion_ms ? { fps, duracion_ms } : {}) })
    } finally {
      await archivo.close().catch(() => undefined)
    }
  }
  return escritos
}

/**
 * Guarda los fondos del paquete que faltan aquí. Uno que falle no detiene la importación: esas canciones se
 * ven con su color o degradado.
 */
export async function importarFondos(
  p: PuertosCopias,
  fondos: readonly FondoManifiesto[],
  extraer: (a: ArchivoManifiesto, destino: string) => Promise<void>,
  cancelado: () => boolean
): Promise<void> {
  const dir = dirFondos(p)
  for (const f of fondos) {
    if (cancelado()) return
    const archivo = f.ruta.slice('fondos/'.length)
    const id = archivo.slice(0, 64)
    const ficha = join(dir, `${id}.json`)
    if (await readFile(ficha).catch(() => null)) continue
    const temporal = join(dir, `.${archivo}`)
    try {
      const medio = medioElegidoSchema.parse({
        id,
        tipo: archivo.endsWith('.webm') ? 'video' : 'imagen',
        ...(f.fps && f.duracion_ms ? { fps: f.fps, duracion_ms: f.duracion_ms } : {})
      })
      await mkdir(dir, { recursive: true })
      await rm(temporal, { force: true })
      await extraer(f, temporal)
      await rename(temporal, join(dir, archivo))
      await escribirJsonAtomico(ficha, medio)
    } catch (e) {
      await rm(temporal, { force: true }).catch(() => undefined)
      p.registrar?.('aviso', `importar fondo ${id}: ${String(e)}`)
    }
  }
}
