/** Textos de la vista 03 (docs/ux/03 "Microcopy"); los `add.error.*` salen de `progreso/textos.ts`. */

/** Datos opcionales de la canción (spec 03, claves `add.extra.*`). */
export const TEXTO_EXTRA = {
  invitados: 'Artistas invitados (opcional)',
  invitadosAyuda: 'Escribe un nombre y pulsa Intro.',
  seVera: (texto: string): string => `Se verá como «${texto}».`,
  anio: 'Año (opcional)',
  genero: 'Género (opcional)',
  etiquetas: 'Etiquetas (opcional)',
  etiquetasAyuda: 'Para encontrarla después: «fiesta», «para dúo»… Pulsa Intro tras cada una.',
  lleno: (max: number): string => `Has llegado al máximo de ${max}.`,
  quitar: (valor: string): string => `Quitar «${valor}»`,
  reparto: (artista: string, invitados: readonly string[]): string =>
    `Parece una colaboración: ${artista}, con ${invitados.join(', ')}.`,
  repartir: 'Separar invitados'
} as const

export const TEXTO = {
  titulo: 'Añadir canción',
  pregunta: '¿Qué quieres añadir?',
  origen: 'Origen de la canción',
  origenArchivo: 'Archivos de tu equipo',
  origenYoutube: 'Enlaces de YouTube',
  arrastre: 'Arrastra aquí un archivo, varios o una carpeta entera',
  soltar: 'Suelta para añadir',
  o: 'o',
  elegir: 'Elegir archivos…',
  elegirCarpeta: 'Elegir carpeta…',
  formatos: 'MP3, M4A, FLAC, WAV, OGG/Opus, WebM · vídeo MP4, MKV, MOV',
  leyendo: 'Leyendo el audio…',
  datosTitulo: 'Revisa los datos de la canción',
  datosAyuda:
    'Los hemos rellenado por ti. Con ellos buscamos la letra y elegimos el tema. Puedes cambiarlos después.',
  campoTitulo: 'Título',
  campoArtista: 'Artista',
  campoAlbum: 'Álbum',
  campoAlbumAyuda: 'Opcional, ayuda a encontrar la letra exacta',
  tituloVacio: 'Escribe un título.',
  continuar: 'Continuar',
  cancelar: 'Cancelar',
  guardado: 'Guardado',
  notaResumen: 'Para usar otro audio, añade una canción nueva.',
  otroArchivo: 'Elegir otro archivo',
  copiarDetalles: 'Copiar detalles',
  // 0.2.2 · Feature 6 (`add.dato.*`)
  sugerencias: 'Mostrar sugerencias de tu biblioteca',
  numCanciones: (n: number): string => (n === 1 ? '1 canción' : `${n} canciones`),
  opcionSugerencia: (nombre: string, n: number): string =>
    `${nombre}, ${n === 1 ? '1 canción' : `${n} canciones`}`,
  sinArtista: 'Sin artista es más difícil encontrar la letra.',
  dudoso: (procedencia: string): string => `${procedencia}: compruébalo`,
  dudosoInvertido: 'Hemos intercambiado título y artista: compruébalo',
  unificar: (valor: string): string => `¿Te refieres a «${valor}», que ya está en tu biblioteca?`,
  usar: (valor: string): string => `Usar «${valor}»`,
  dejarlo: 'Dejarlo así',
  intercambiar: 'Intercambiar título y artista',
  intercambiado: 'Título y artista intercambiados.',
  // 0.2.2 · Feature 5 (F6-N7 y F6-N8)
  busquedaLrclib: 'Al continuar buscaremos la letra en LRCLIB con estos datos.',
  cambiarEnAjustes: 'Cambiar en Ajustes',
  origenLrclib: 'Tomado de LRCLIB',
  quitar: 'Quitar',
  sugerenciaLrclib: (titulo: string, artista: string): string =>
    `LRCLIB la llama «${titulo}», de «${artista}».`,
  usarEstosDatos: 'Usar estos datos'
} as const

/** `add.dato.origen.*`: bajo cada campo prerrellenado. */
export const ORIGEN_DATO = {
  etiquetas: 'De las etiquetas del archivo',
  nombre: 'Del nombre del archivo',
  carpeta: 'Del nombre de la carpeta',
  video: 'Del título del video',
  pista: 'De los datos de la canción en YouTube',
  canal: 'Del nombre del canal',
  lista: 'Del nombre de la lista',
  biblioteca: 'Como en tu biblioteca'
} as const

/** Pestaña "Enlace de YouTube" (docs/ux/03: `add.legal.*`, `add.url.*`, `add.pendiente.*`). */
export const TEXTO_YT = {
  legalSoloUnaVez: 'Solo te lo mostraremos esta vez. Puedes releerlo en Ajustes.',
  legalAceptar: 'Entendido',
  legalRechazar: 'Usar un archivo en su lugar',
  urlEtiqueta: 'Enlaces de YouTube',
  urlAyuda:
    'Pega el enlace de un video, varios enlaces (uno por renglón) o el de una lista de reproducción o un álbum.',
  buscar: 'Buscar',
  buscando: 'Buscando…',
  completando: 'Completando título, artista y álbum. Puedes seguir eligiendo.',
  reintentoYtdlp:
    'Actualizando el descargador de YouTube y volviendo a buscar… Puede tardar hasta medio minuto.',
  descargar: 'Descargar y continuar',
  usarArchivo: 'Usar un archivo de tu equipo',
  pendienteTitulo: 'Falta descargar el audio.',
  pendienteCuerpo: 'Cancelaste la descarga antes de que terminara.',
  descargarAhora: 'Descargar ahora',
  otroEnlace: 'Usar otro enlace',
  reintentar: 'Reintentar',
  interrumpidoTitulo: 'La descarga se interrumpió',
  interrumpidoCuerpo: 'porque se cerró la aplicación.',
  errorAceptar: 'No se pudo guardar tu respuesta. Vuelve a intentarlo.'
} as const

/** Primera pantalla (docs/ux/03 · «Ya es instrumental»: `add.tipo.*`). */
export const TIPO = {
  titulo: '¿Qué tipo de audio es?',
  fuente: '¿De dónde viene?',
  siguiente: 'Siguiente',
  atras: 'Atrás',
  fuenteElegida: 'Fuente',
  cambiar: 'Cambiar',
  voz: 'Con voz',
  vozAyuda: 'Separaremos la voz para que puedas cantar encima.',
  musica: 'Instrumental',
  musicaAyuda: 'Ya no tiene voz: pasas directo a la letra. No tendrá voz guía.',
  sugerencia: 'Por el nombre, parece que ya no tiene voz.',
  sugerenciaUsar: 'Cambiar a «Instrumental»',
  faltaTodo: 'Elige el tipo de audio y de dónde viene.',
  faltaTipo: 'Falta elegir el tipo de audio.',
  faltaArchivo: 'Falta elegir un archivo.',
  faltaVideo: 'Falta elegir un video.',
  lote: 'Todas son instrumentales, sin voz'
} as const

/** «Cómo se prepara» (docs/ux/03 · Funciones opcionales). */
export const PREPARA = {
  titulo: 'Cómo se prepara',
  idioma: 'Idioma principal de la canción (opcional)',
  idiomas: [
    ['', 'Detectar automáticamente'],
    ['es', 'Español'],
    ['en', 'Inglés'],
    ['pt', 'Portugués'],
    ['otro', 'Otro idioma']
  ],
  otroAyuda:
    'Puedes cantarla igual. Escribir la letra y sincronizar con la voz solo funcionan en español, inglés y portugués por ahora.',
  mezcla: 'Mezcla varios idiomas',
  mezclaAyuda:
    'Por ejemplo, un rap en español con frases en inglés. Reconoceremos el idioma de cada línea.',
  letra: 'Letra',
  buscar: 'Buscarla en internet',
  buscarAyuda:
    'Lo más rápido y fiable. Se envían el título, el artista, el álbum y la duración a LRCLIB.',
  pegar: 'Pegarla yo',
  pegarAyuda: 'Si ya la tienes escrita.',
  transcribir: 'Escribirla desde la voz',
  transcribirAyuda: 'Un borrador para corregir.',
  siFalta: 'Si no aparece, escribirla desde la voz',
  pideTranscribir: '¿La letra no está en internet? La app puede escribir un borrador.',
  sincronizar: 'Sincronizar cada palabra con la voz',
  coros: 'Tiene coros de apoyo',
  corosAyuda:
    'Lo que venga entre paréntesis en la letra se tratará como coro al sincronizar, para que no mueva la voz principal. En el editor decides si se marca.',
  pideSincronizar:
    'La app puede marcar cada palabra por ti. Sin esta función se usan los tiempos de la letra encontrada, o los marcas en el editor.',
  pideSeparar:
    'Para quitar la voz hace falta «Separar la voz del instrumental». Mientras tanto puedes buscar la versión karaoke o usar un instrumental.',
  necesitaSeparar: 'Necesita la función «Separar la voz del instrumental».',
  faltaSeparar: 'Descarga la función para separar la voz, o elige «Instrumental».',
  haremos: 'Esto es lo que haremos',
  plan: {
    separar: 'Separar la voz',
    separarEspera: 'Espera a que termine la descarga.',
    buscar: 'Buscar la letra en internet',
    siFaltaVoz: 'Si no aparece, se escribe desde la voz.',
    siFaltaPegar: 'Si no aparece, podrás pegarla.',
    pegar: 'Usar la letra que pegues',
    transcribir: 'Escribir la letra desde la voz',
    dudosos: 'Los tramos dudosos quedarán marcados.',
    sincronizar: 'Sincronizar cada palabra con la voz',
    porLinea: 'Línea por línea, según su idioma.',
    dudosas: 'Las líneas dudosas quedarán marcadas.',
    tiemposLetra: 'Usar los tiempos de la letra encontrada',
    tiemposLetraAyuda: 'Si no los trae, los marcas en el editor.',
    tiemposEditor: 'Marcar los tiempos en el editor',
    tiemposAprox: 'Poner tiempos aproximados',
    tiemposAproxAyuda: 'Los ajustas en el editor.',
    revisar: 'Dejarla lista para revisar'
  }
} as const

export const BUSCAR = {
  origen: 'Buscar en YouTube',
  etiqueta: 'Título o artista',
  buscar: 'Buscar',
  buscando: 'Buscando…',
  cancelar: 'Cancelar',
  karaoke: 'Buscar versión karaoke',
  ayuda: 'Lo que escribas se envía a YouTube solo al pulsar «Buscar».',
  vacio: 'Escribe qué buscar.',
  nada: 'No hay resultados. Prueba con otras palabras o pega el enlace del video.',
  resultados: 'Resultados de YouTube',
  n: (n: number): string => (n === 1 ? '1 resultado' : `${n} resultados`)
} as const

export const TRATO = {
  titulo: '¿Qué hacemos con el video?',
  youtube: { audio: 'Descargar solo el audio', video: 'Descargar el video' },
  local: { audio: 'Usar solo el audio', video: 'Usar el video' },
  audioAyuda: 'Lo que ocupa menos. La letra se ve con el estilo que elijas.',
  videoAyuda: 'Se guarda en tu equipo y se reproduce sin internet. Ocupa más espacio.',
  talCual: 'El video ya muestra la letra: reproducirlo tal cual',
  talCualSi: 'Quedará lista para cantar, sin buscar la letra.',
  talCualNo: 'El video irá de fondo, con la letra de la app encima.'
} as const

export const textoLeido = (nombre: string, duracion: string): string =>
  `Audio leído: ${nombre} · ${duracion}`

/** `add.letraLocal`: el `.lrc` que estaba junto al audio (ADR 0051). */
export const textoLetraLocal = (nombre: string): string =>
  `Letra encontrada junto al archivo: ${nombre}`

/**
 * `add.aviso.larga`. La cifra ("unos {n} minutos en tu equipo") viene de
 * `runtime.estimarSeparacion` (0067); sin ella se omite el paréntesis.
 */
export const textoLarga = (duracion: string, minutos: number | null = null): string =>
  `Esta canción dura ${duracion}. Separarla tardará más de lo normal` +
  (minutos === null ? '.' : ` (unos ${minutos} minutos en tu equipo).`)
