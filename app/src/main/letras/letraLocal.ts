import { constants } from 'node:fs'
import { lstat, mkdir, open, readdir, realpath, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import { contarLineas, type ElementoLetra } from '../../shared'
import { MAX_BYTES_LETRA, esLrc, lrcALetra } from '../../shared/letras'
import { decodificarTextoLetra } from './servicio'

/**
 * La letra `.lrc` que está junto al audio con su mismo nombre (ADR 0051). Es un archivo ajeno: solo se lee si es
 * un archivo normal de esa misma carpeta (nunca un enlace), cabe en el límite y es un LRC legible. Se guarda una
 * copia en la canción, para que sirva sin conexión y aunque el original ya no esté.
 */

const COPIA = ['fuente', 'letra.lrc'] as const

/** Texto del archivo si es una letra válida; `null` en cualquier otro caso. */
async function leerLrc(ruta: string): Promise<string | null> {
  try {
    const antes = await lstat(ruta)
    if (!antes.isFile() || antes.size === 0 || antes.size > MAX_BYTES_LETRA) return null
    // En Windows no existe `O_NOFOLLOW`: se comprueba que lo abierto es lo que se miró.
    const archivo = await open(ruta, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    try {
      const info = await archivo.stat()
      if (!info.isFile() || info.ino !== antes.ino || info.size > MAX_BYTES_LETRA) return null
      const bytes = Buffer.alloc(info.size)
      const { bytesRead } = await archivo.read(bytes, 0, info.size, 0)
      const texto = decodificarTextoLetra(bytes.subarray(0, bytesRead))
      return texto !== null && lineasDe(texto) ? texto : null
    } finally {
      await archivo.close()
    }
  } catch {
    return null
  }
}

function lineasDe(texto: string): ElementoLetra[] | null {
  if (!esLrc(texto)) return null
  try {
    const { lineas } = lrcALetra(texto)
    return contarLineas({ lineas }) > 0 ? lineas : null
  } catch {
    return null
  }
}

/** Ruta del `.lrc` con el mismo nombre que el audio, en su misma carpeta; `null` si no hay. */
export async function buscarLrcJunto(audio: string): Promise<string | null> {
  try {
    const carpeta = dirname(await realpath(audio))
    const nombre = basename(audio, extname(audio)).normalize('NFC').toLowerCase()
    for (const e of await readdir(carpeta, { withFileTypes: true })) {
      if (!e.isFile() || extname(e.name).toLowerCase() !== '.lrc') continue
      if (basename(e.name, extname(e.name)).normalize('NFC').toLowerCase() === nombre) {
        return join(carpeta, e.name)
      }
    }
  } catch {
    // Sin permiso o sin carpeta: es como si no hubiera letra.
  }
  return null
}

/** Copia la letra junto al audio en la carpeta de la canción. Devuelve si había una válida. Nunca lanza. */
export async function guardarLetraLocal(
  audio: string,
  carpetaCancion: string,
  registrar?: (nivel: 'aviso' | 'error', mensaje: string) => void
): Promise<boolean> {
  const ruta = await buscarLrcJunto(audio)
  const texto = ruta && (await leerLrc(ruta))
  if (!texto) return false
  try {
    await mkdir(join(carpetaCancion, COPIA[0]), { recursive: true })
    await writeFile(join(carpetaCancion, ...COPIA), texto, 'utf8')
    return true
  } catch (e) {
    registrar?.('aviso', `no se pudo guardar la letra junto al audio: ${String(e)}`)
    return false
  }
}

/** Líneas de la copia guardada en la canción; `null` si no tiene. */
export async function leerLetraLocal(carpetaCancion: string): Promise<ElementoLetra[] | null> {
  const texto = await leerLrc(join(carpetaCancion, ...COPIA))
  return texto === null ? null : lineasDe(texto)
}
