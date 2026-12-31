import type {
  Cancion,
  CodigoError,
  Estilo,
  Letra,
  MedioElegidoIpc,
  Pasos,
  Preparacion,
  UsoVideo
} from '../../shared'
import type { ResumenCancion } from './resumen'

/** Error de una operación de escritura de la biblioteca, con código estable. */
export class ErrorBiblioteca extends Error {
  constructor(
    readonly codigo: CodigoError,
    mensaje: string
  ) {
    super(mensaje)
    this.name = 'ErrorBiblioteca'
  }
}

/** Datos para crear una canción (el servicio rellena id, fechas, estado y estilo). */
export interface DatosNuevaCancion {
  metadatos: Cancion['metadatos']
  fuente: Cancion['fuente']
  pistas?: Cancion['pistas']
  letra?: Letra | null
  /** Por defecto todos `pendiente`; lo indicado sustituye al paso entero. */
  pasos?: Partial<Pasos>
}

/** Cambio parcial tipado. No admite `id`, `creada`, `modificada` ni `estado`. */
export interface CambioCancion {
  /** Portada propia ya guardada en `fondos/` (ADR 0040); `null` la quita. */
  portada?: Cancion['portada'] | null
  /** Video de la canción ya guardado en `fondos/`; con `tal_cual`, la canción queda lista (ADR 0037). */
  video?: { medio: MedioElegidoIpc; uso: UsoVideo }
  /** `true`: karaoke de YouTube sin descargar, listo al momento; `false`: hay que descargarlo (ADR 0042). */
  directo?: boolean
  metadatos?: Partial<Cancion['metadatos']>
  fuente?: Partial<Cancion['fuente']>
  pistas?: Cancion['pistas']
  letra?: Letra | null
  estilo?: Estilo
  /** `null` retira el registro (la preparación detenida sin haber hecho nada). */
  preparacion?: Preparacion | null
  /** Nota de calidad (ADR 0049). */
  calidad?: NonNullable<Cancion['calidad']>
  /** Por paso, se fusionan los campos indicados. */
  pasos?: { [P in keyof Pasos]?: Partial<Pasos[P]> }
}

export interface OpcionesActualizar {
  /** Espera para agrupar escrituras seguidas (ADR 0006: ~1000 para el editor). */
  debounceMs?: number
}

export type EventoCancion =
  { id: string; resumen: ResumenCancion; eliminada?: false } | { id: string; eliminada: true }

/** Sustitución de la fuente de una canción sin audio (ADR 0006, Revisiones; preguntas/0014 §3). */
export interface DatosSustitucionFuente {
  /** Ruta absoluta de la `mezcla.<ext>` ya preparada (se mueve a `fuente/` con el mismo nombre). */
  mezclaOrigen: string
  fuente: Cancion['fuente']
  metadatos: Cancion['metadatos']
}

export interface ImportacionPreparada {
  id: string
  ruta: string
}

/** Subconjunto de `electron.shell` que usa el servicio (inyectable). */
export interface ShellBiblioteca {
  trashItem(ruta: string): Promise<void>
  /** Devuelve '' si todo fue bien, o un mensaje de error (como Electron). */
  openPath(ruta: string): Promise<string>
}
