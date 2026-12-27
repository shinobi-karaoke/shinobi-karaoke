import type { VideoSala, VideosSala, YoutubeSala } from '../../shared/sala'
import type { ServicioBiblioteca } from '../biblioteca'
import type { ServicioYoutube } from '../fuente/youtube'

/** Un karaoke rara vez pasa de aquí; así nadie llena el disco con una recopilación. */
export const DURACION_MAXIMA_MS = 15 * 60_000

const conKaraoke = (texto: string): string =>
  /\bkaraoke\b/i.test(texto) ? texto : `${texto} karaoke`

/** Pedir karaokes de YouTube desde la sala (ADR 0038, revisión 2026-12-27). */
export function youtubeDeSala(
  biblioteca: Pick<ServicioBiblioteca, 'obtener' | 'suscribir' | 'indiceDuplicados'>,
  youtube: Pick<ServicioYoutube, 'buscarParaSala' | 'crearKaraoke' | 'descargarDirecta'>,
  avisoAceptado: () => boolean,
  registrar: (mensaje: string) => void = () => undefined
): YoutubeSala {
  return {
    disponible: avisoAceptado,
    buscar: async (texto) =>
      (await youtube.buscarParaSala(conKaraoke(texto)))
        .map(({ duracionS, miniaturaDataUrl, ...v }) => ({
          ...v,
          duracionMs: Math.round(duracionS * 1000),
          miniatura: miniaturaDataUrl
        }))
        .filter((v) => v.duracionMs <= DURACION_MAXIMA_MS),
    preparar: async (video, videos) => {
      try {
        return await preparar(video, videos)
      } catch (e) {
        registrar(`no se pudo preparar ${video.id}: ${String(e)}`)
        throw e
      }
    }
  }

  async function preparar(video: VideoSala, videos: VideosSala): Promise<string> {
    const ya = biblioteca
      .indiceDuplicados()
      .find((c) => c.youtubeId === video.id && biblioteca.obtener(c.id)?.estado === 'lista')
    // Estaba sin descargar y ahora se quiere en el equipo.
    const bajar = ya && videos === 'descargar' && biblioteca.obtener(ya.id)?.fuente?.directo
    if (ya && !bajar) return ya.id
    if (bajar) await youtube.descargarDirecta(ya.id)
    const { id } = bajar ? ya : await youtube.crearKaraoke(video, videos === 'reproducir')
    await new Promise<void>((ok, error) => {
      const mirar = (): boolean => {
        const c = biblioteca.obtener(id)
        if (c?.estado === 'lista') ok()
        else if (!c || ['error', 'interrumpido'].includes(c.pasos.fuente.estado)) {
          error(new Error('No se pudo descargar el video.'))
        } else return false
        return true
      }
      if (mirar()) return
      const baja = biblioteca.suscribir(() => {
        if (mirar()) baja()
      })
    })
    return id
  }
}
