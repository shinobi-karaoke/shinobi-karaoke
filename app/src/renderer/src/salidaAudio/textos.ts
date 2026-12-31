/** Textos de la spec 15 (`sal.*`). */
export const SAL = {
  karaoke: 'Salida del karaoke',
  editor: 'Salida del editor',
  predeterminada: (nombre: string | null): string =>
    nombre ? `Predeterminada del sistema (${nombre})` : 'Predeterminada del sistema',
  misma: 'La misma del karaoke',
  silencio: 'Silencio',
  sinConectar: (nombre: string): string => `${nombre} (no conectado)`,
  karaokeAyuda: 'Por aquí suenan la otra pantalla, la música entre canciones y el reproductor.',
  editorAyuda: 'Con otra salida o en silencio, puedes editar mientras suena el karaoke.',
  karaokeFalta: 'No está conectado. Mientras tanto suena por la predeterminada del sistema.',
  motivo: {
    falta: 'No está conectado. Mientras tanto el editor suena por la predeterminada del sistema.',
    faltaSesion: 'No está conectado. El editor está en silencio para no mezclarse con el karaoke.',
    coincide: 'El karaoke suena por esa misma salida: el editor está en silencio.'
  },
  fallo: 'No se pudo usar esa salida: el editor está en silencio. Elige otra.',
  sinOnda: 'Estás en silencio y no hay onda de la voz: guíate por el tiempo y la línea de tiempo.',
  boton: (salida: string): string => `Salida del editor: ${salida}`,
  toast: {
    karaokeFuera: (n: string): string =>
      `Se desconectó «${n}». El karaoke suena por la predeterminada del sistema.`,
    karaokeVuelve: (n: string): string => `«${n}» volvió. El karaoke suena otra vez por ahí.`,
    editorFuera: (n: string): string =>
      `Se desconectó «${n}». El editor suena por la predeterminada del sistema.`,
    editorFueraSesion: (n: string): string =>
      `Se desconectó «${n}». El editor queda en silencio mientras el karaoke esté abierto.`,
    editorVuelve: (n: string): string => `«${n}» volvió. El editor suena otra vez por ahí.`
  },
  errorGuardar: 'No se pudo guardar la salida de audio.'
} as const

/** Chromium añade el identificador USB al nombre: «Cascos (1234:abcd)». */
export const nombreDe = (etiqueta: string | null): string =>
  (etiqueta ?? '').replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') || 'Dispositivo sin nombre'
