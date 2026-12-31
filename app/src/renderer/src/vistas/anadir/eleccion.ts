import type { ReactNode } from 'react'
import type { EleccionVoz, UsoVideo } from '@shared/cancion'

/** Tipo de audio de la primera pantalla de «Añadir canción» (docs/ux/03 · «Ya es instrumental», ADR 0035). */
export type TipoAudioElegido = 'voz' | 'instrumental'

/** Lo que un panel de fuente cuenta de lo elegido. */
export interface FuenteElegida {
  /** Nombre del archivo o título del video. */
  nombre: string
  /** Tiene imagen: se pregunta qué hacer con el video. */
  conVideo?: boolean
  deYoutube?: boolean
}

/** Las dos pantallas: tipo y fuente, y «Revisa los datos». */
export type PasoAnadir = 'fuente' | 'datos'

/** Lo que la vista pasa a los dos paneles de fuente. */
export interface PropsPasoAnadir {
  paso: PasoAnadir
  tipo: TipoAudioElegido | null
  /** La fuente está lista, o deja de estarlo (`null`). */
  alElegir(fuente: FuenteElegida | null): void
  /** Hay una lectura o una búsqueda en curso, con su propio «Cancelar». */
  alOcupar(ocupado: boolean): void
  alAtras(): void
  /** Guardar también el video, y para qué (ADR 0037). */
  video?: UsoVideo
  /** «Cómo se prepara», para encima de los botones de «Revisa los datos». */
  prepara?: ReactNode
  eleccion?: EleccionVoz
}

const SIN_VOZ = /\b(karaoke|instrumental|backing[\s_-]*track|sin[\s_-]*voz)\b/i

/** El nombre sugiere una pista sin voz. Los guiones bajos cuentan como espacios. */
export const pareceInstrumental = (nombre: string): boolean =>
  SIN_VOZ.test(nombre.replaceAll('_', ' '))
