import type { FuncionId } from './funciones'

export interface Novedad {
  titulo: string
  texto: string
  /** Función que se puede descargar desde aquí. */
  funcion?: FuncionId
  /** Botón que lleva a Ajustes → «Funciones y modelos». */
  aFunciones?: true
}

export interface NovedadesVersion {
  /**
   * Versión a la que pertenecen. `null` hasta el corte: la pantalla no se abre sola (docs/workflow.md).
   * Una versión que solo corrige errores no la cambia, y así no se repite.
   */
  version: string | null
  puntos: readonly Novedad[]
}

/** Lo más importante de la última versión con novedades (docs/ux/14). Máximo cuatro. */
export const NOVEDADES: NovedadesVersion = {
  version: null,
  puntos: [
    {
      titulo: 'Sincronizar la letra con la voz',
      texto:
        'Un botón en el editor marca cada palabra por ti. Funciona también con canciones que ya tienes.',
      funcion: 'sincronizar'
    },
    {
      titulo: 'Escribir la letra desde la voz',
      texto: 'Si la letra no está en internet, la app te da un borrador para corregir.',
      funcion: 'transcribir'
    },
    {
      titulo: 'Elige qué ocupa espacio',
      texto:
        '¿Solo usas karaokes de YouTube o instrumentales? Ahora puedes quitar los modelos y liberar espacio.',
      aFunciones: true
    }
  ]
}

const PROYECTO = 'https://github.com/shinobi-karaoke/shinobi-karaoke/releases'
export const enlaceCambios = (version: string | null): string =>
  version ? `${PROYECTO}/tag/v${version}` : PROYECTO

/** ¿Se abre sola? Una vez por versión con novedades, y nunca en una instalación nueva. */
export const tocaMostrarNovedades = (
  version: string | null,
  vista: string | null,
  instalada: boolean
): boolean => version !== null && instalada && vista !== version
