import type { CodigoErrorSala } from '@shared/sala'

/** Textos de la sala (docs/ux/11): página del celular, diálogo de quien organiza y pantalla del público. */
export const SALA = {
  titulo: 'Pide tu canción',
  nombre: 'Tu nombre',
  nombreAyuda: 'Saldrá en la pantalla cuando te toque.',
  codigo: 'Código de la sala',
  entrar: 'Entrar',
  entrando: 'Entrando…',
  hola: (nombre: string) => `Hola, ${nombre}`,
  canciones: 'Canciones',
  cola: 'Cola',
  buscar: 'Buscar por título o artista',
  sinCanciones: 'Todavía no hay canciones listas en la biblioteca.',
  sinResultados: 'No hay canciones con ese texto.',
  youtube: 'YouTube',
  buscarVideo: 'Canción o artista',
  buscarYa: 'Buscar',
  buscando: 'Buscando…',
  youtubeAyuda:
    'Busca un karaoke en YouTube. Se verá en la pantalla de la fiesta y entra solo en la cola.',
  sinVideos: 'No encontramos karaokes con ese texto.',
  preparandoVideo: (titulo: string) => `Descargando «${titulo}». Entrará en la cola al terminar.`,
  abriendoVideo: (titulo: string) => `Preparando «${titulo}». Entrará en la cola en un momento.`,
  preparando: 'Descargando',
  abriendo: 'Preparando',
  fallo: 'No se pudo preparar. Prueba con otro video.',
  pedir: 'Pedir',
  pedirDe: (titulo: string) => `Pedir «${titulo}»`,
  pedida: (titulo: string) => `«${titulo}» está en la cola.`,
  enviada: (titulo: string) => `Enviada «${titulo}». Falta que la aprueben.`,
  retirar: 'Retirar',
  retirarDe: (titulo: string) => `Retirar «${titulo}»`,
  suena: 'Suena ahora',
  esperando: 'Esperando aprobación',
  siguientes: 'A continuación',
  colaVacia: 'No hay nada en la cola. ¡Pide la primera!',
  canta: (nombre: string) => `Canta: ${nombre}`,
  tuya: 'Tuya',
  cerradas: 'Ahora no se admiten más canciones.',
  sinConexion: 'Sin conexión con la sala. Volviendo a intentar…',
  terminada: 'La sala se cerró o ya no estás en ella. Vuelve a escanear el código para entrar.'
} as const

export const ERROR_SALA: Record<CodigoErrorSala, string> = {
  CODIGO_INCORRECTO: 'Ese código no es de esta sala. Míralo en la pantalla.',
  DEMASIADOS_INTENTOS: 'Demasiados intentos. Espera un minuto.',
  NOMBRE_NO_VALIDO: 'Escribe un nombre de 1 a 24 letras.',
  SALA_LLENA: 'La sala está llena.',
  FUERA: SALA.terminada,
  PETICIONES_CERRADAS: SALA.cerradas,
  LIMITE: 'Ya tienes 5 canciones esperando. Pide otra cuando cantes una.',
  CANCION_NO_DISPONIBLE: 'Esa canción ya no está disponible.',
  NO_ENCONTRADA: 'Esa canción ya no está en la cola.',
  COLA_LLENA: 'La cola está llena.',
  SIN_YOUTUBE: 'Ahora no se pueden pedir karaokes de YouTube.',
  OCUPADO: 'Hay otras búsquedas en marcha. Vuelve a intentarlo en unos segundos.',
  BUSQUEDA_FALLIDA: 'No se pudo buscar en YouTube. Vuelve a intentarlo.',
  NO_VALIDO: 'Algo salió mal. Vuelve a intentarlo.'
}

/** Diálogo de quien organiza. */
export const ORG = {
  boton: 'Pedir desde el celular…',
  botonAbierta: (n: number) => `Sala abierta · ${n}`,
  botonPeticiones: (n: number) =>
    n === 1 ? '1 petición por aprobar' : `${n} peticiones por aprobar`,
  titulo: 'Pedir canciones desde el celular',
  intro:
    'Tus invitados escanean un código y piden canciones de tu biblioteca. Tienen que estar en la misma red wifi que este equipo.',
  privacidad:
    'Solo ven títulos, artistas y la cola. La conexión no va cifrada: úsala en una red de confianza.',
  permiso:
    'La primera vez, tu sistema puede preguntar si dejas que la app reciba conexiones. Acéptalo en redes privadas.',
  mostrarQr: 'Mostrar el QR en pantalla',
  ocultarQr: 'Quitar el QR',
  abrir: 'Abrir la sala',
  abriendo: 'Abriendo…',
  cerrarSala: 'Cerrar la sala',
  listo: 'Listo',
  escanea: 'Escanea para pedir',
  codigo: 'Código',
  sinRed: 'Este equipo no está conectado a ninguna red. Conéctalo y vuelve a abrir la sala.',
  direccion: 'Dirección',
  noEntra:
    '¿No abre en el celular? Comprueba que está en la misma wifi. Si el navegador pide permiso para conectarse a dispositivos cercanos, acéptalo. Algunas redes de invitados, hoteles o empresas no dejan que los equipos se vean.',
  aprobar: 'Aprobar cada canción antes de que entre en la cola',
  acepta: 'Aceptar canciones',
  pedibles: 'Qué pueden pedir',
  pediblesOpciones: {
    lista: ['Solo mis canciones listas', 'Las de tu biblioteca marcadas como «Lista».'],
    youtube: ['También karaokes de YouTube', 'Buscan desde el celular. Hasta 15 minutos por video.']
  },
  videos: 'Los karaokes de YouTube',
  videosOpciones: {
    reproducir: [
      'Solo reproducirlos',
      'No ocupan espacio y necesitan internet. Quedan en tu biblioteca como «Sin descargar», por si luego los quieres.'
    ],
    descargar: ['Descargarlos', 'Ocupan espacio en este equipo y se pueden ver sin internet.']
  },
  youtubeSinAviso:
    'Para que puedan pedir karaokes de YouTube, acepta antes su aviso en «Añadir canción».',
  preparando: 'Preparando de YouTube',
  peticiones: 'Por aprobar',
  aceptarDe: (t: string, n: string) => `Aceptar «${t}» de ${n}`,
  rechazarDe: (t: string, n: string) => `Rechazar «${t}» de ${n}`,
  aceptar: 'Aceptar',
  rechazar: 'Rechazar',
  personas: (n: number) => (n === 1 ? '1 persona en la sala' : `${n} personas en la sala`),
  nadie: 'Todavía no ha entrado nadie.',
  sacar: 'Sacar',
  sacarDe: (n: string) => `Sacar a ${n}`,
  error: 'No se pudo abrir la sala.'
} as const
