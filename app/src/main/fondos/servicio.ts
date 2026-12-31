import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import {
  medioElegidoSchema,
  type Cancion,
  type Catalogo,
  type MedioElegidoIpc,
  type Portada,
  type PortadaNueva,
  type UsoVideo
} from '../../shared'
import type { CambioCancion } from '../biblioteca/operaciones'
import type { DialogoArchivos } from '../fuente/archivo'
import type { ejecutar } from '../trabajos/worker'

const EXTENSIONES = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'mp4', 'm4v', 'mov', 'webm', 'mkv']

const resultadoSchema = z.object({
  tipo: z.enum(['imagen', 'video']),
  fps: z.number().positive().nullable(),
  duracion_ms: z.number().int().positive().nullable()
})

/** Nombre del archivo servible de un medio. */
export const archivoDeMedio = (m: Pick<MedioElegidoIpc, 'id' | 'tipo'>): string =>
  `${m.id}.${m.tipo === 'video' ? 'webm' : 'jpg'}`

/** Ids de los medios que usan las canciones y los temas; `null` si alguno no se puede leer. */
export function fondosEnUso(
  biblioteca: {
    listar(): readonly { id: string; danada: boolean }[]
    obtener(id: string): Cancion | null
  },
  temas: Readonly<Catalogo> | null
): Set<string> | null {
  if (!temas) return null
  const usados = new Set<string>()
  const anotar = (e: Cancion['estilo']): void => {
    if (e.fondo_medio) usados.add(e.fondo_medio.id)
  }
  for (const t of temas.temas) anotar(t.estilo)
  for (const { id, danada } of biblioteca.listar()) {
    const c = danada ? null : biblioteca.obtener(id)
    if (!c) return null
    anotar(c.estilo)
    if (c.portada) usados.add(c.portada.imagen).add(c.portada.original)
  }
  return usados
}

/** Guarda las dos imágenes de una portada por su contenido, como un fondo más (ADR 0040). */
export async function guardarPortada(dir: string, p: PortadaNueva): Promise<Portada> {
  return {
    ...p.ajuste,
    imagen: (await guardarImagen(dir, p.imagen)).id,
    original: (await guardarImagen(dir, p.original)).id
  }
}

/** Guarda en `fondos/` un JPEG que compuso la interfaz. */
export async function guardarImagen(dir: string, jpeg: Uint8Array): Promise<MedioElegidoIpc> {
  await mkdir(dir, { recursive: true })
  const id = createHash('sha256').update(jpeg).digest('hex')
  const medio = medioElegidoSchema.parse({ id, tipo: 'imagen' })
  const parcial = join(dir, `.${id}.jpg`)
  await writeFile(parcial, jpeg)
  await rename(parcial, join(dir, archivoDeMedio(medio)))
  await writeFile(join(dir, `${id}.json`), JSON.stringify(medio) + '\n')
  return medio
}

/** Guarda en `fondos/` un video que el worker ya preparó para una canción (ADR 0037). */
export async function adoptarVideo(
  dir: string,
  origen: string,
  datos: { id: string; fps: number; duracion_ms: number }
): Promise<MedioElegidoIpc> {
  const medio = medioElegidoSchema.parse({ ...datos, tipo: 'video' })
  await mkdir(dir, { recursive: true })
  await rename(origen, join(dir, archivoDeMedio(medio)))
  await writeFile(join(dir, `${medio.id}.json`), JSON.stringify(medio) + '\n')
  return medio
}

/** Cambio de canción que añade su video, si el worker lo preparó. */
export async function cambioPorVideo(
  dirDatos: string,
  cancionId: string,
  uso: UsoVideo | undefined,
  video: { id: string; fps: number; duracion_ms: number } | undefined
): Promise<Pick<CambioCancion, 'video'>> {
  if (!uso || !video) return {}
  const origen = join(dirDatos, 'biblioteca', cancionId, 'fuente', 'video.webm')
  return { video: { medio: await adoptarVideo(join(dirDatos, 'fondos'), origen, video), uso } }
}

export interface DependenciasFondos {
  /** `<datos>/fondos`. */
  dir: string
  dialogo: DialogoArchivos
  ejecutar: typeof ejecutar
  emitirProgreso(valor: number | null): void
}

/**
 * Imágenes y videos de fondo (ADR 0036): un archivo por contenido en `fondos/`, con `<id>.json` al
 * lado. El `.json` se escribe al final: sin él, el medio no existe y se vuelve a preparar.
 */
export class ServicioFondos {
  private control: AbortController | null = null

  constructor(private readonly deps: DependenciasFondos) {}

  /** Diálogo, conversión y guardado; `null` si se cancela. */
  async elegir(): Promise<MedioElegidoIpc | null> {
    if (this.control) return null
    const control = new AbortController()
    this.control = control
    try {
      const r = await this.deps.dialogo.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Imagen o video', extensions: EXTENSIONES }]
      })
      const ruta = r.canceled ? undefined : r.filePaths[0]
      if (!ruta) return null
      return await this.preparar(ruta, control.signal)
    } catch (e) {
      if (control.signal.aborted) return null
      throw e
    } finally {
      this.control = null
    }
  }

  guardarPortada(p: PortadaNueva): Promise<Portada> {
    return guardarPortada(this.deps.dir, p)
  }

  guardarImagen(jpeg: Uint8Array): Promise<MedioElegidoIpc> {
    return guardarImagen(this.deps.dir, jpeg)
  }

  cancelar(): void {
    this.control?.abort()
  }

  /**
   * Borra los medios que nada usa y los restos de una conversión cortada. Solo al arrancar: después, un
   * paso de deshacer puede volver a necesitarlos. `usados` es `null` si no se sabe con certeza.
   */
  async limpiarAlArrancar(usados: ReadonlySet<string> | null): Promise<number> {
    let borrados = 0
    for (const nombre of await readdir(this.deps.dir).catch(() => [])) {
      const m = /^(\.?)([0-9a-f]{64})\.(?:jpg|webm|json)$/.exec(nombre)
      if (!m || (!m[1] && (!usados || usados.has(m[2]!)))) continue
      await rm(join(this.deps.dir, nombre), { force: true }).then(
        () => borrados++,
        () => undefined
      )
    }
    return borrados
  }

  private async preparar(entrada: string, señal: AbortSignal): Promise<MedioElegidoIpc> {
    this.deps.emitirProgreso(null)
    const hash = createHash('sha256')
    for await (const trozo of createReadStream(entrada, { signal: señal })) {
      hash.update(trozo as Buffer)
    }
    const id = hash.digest('hex')
    const guardado = await this.leer(id)
    if (guardado) return guardado

    await mkdir(this.deps.dir, { recursive: true })
    // El worker añade la extensión; el punto inicial evita confundirlo con un medio terminado.
    const parcial = join(this.deps.dir, `.${id}`)
    try {
      const bruto = await this.deps.ejecutar(
        'importar-fondo',
        { entrada, salida: parcial },
        { señal, alProgreso: ({ valor }) => this.deps.emitirProgreso(valor) }
      )
      const { tipo, fps, duracion_ms } = resultadoSchema.parse(bruto)
      señal.throwIfAborted()
      const medio = medioElegidoSchema.parse({
        id,
        tipo,
        ...(fps && duracion_ms ? { fps, duracion_ms } : {})
      })
      const archivo = archivoDeMedio(medio)
      await rename(join(this.deps.dir, `.${archivo}`), join(this.deps.dir, archivo))
      await writeFile(join(this.deps.dir, `${id}.json`), JSON.stringify(medio) + '\n')
      return medio
    } finally {
      for (const ext of ['jpg', 'webm']) {
        await rm(`${parcial}.${ext}`, { force: true }).catch(() => undefined)
      }
    }
  }

  private async leer(id: string): Promise<MedioElegidoIpc | null> {
    try {
      const medio = medioElegidoSchema.parse(
        JSON.parse(await readFile(join(this.deps.dir, `${id}.json`), 'utf8'))
      )
      await stat(join(this.deps.dir, archivoDeMedio(medio)))
      return medio.id === id ? medio : null
    } catch {
      return null
    }
  }
}
