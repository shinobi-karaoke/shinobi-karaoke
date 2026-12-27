/** Textos de "Pegar la letra" (B), importar y sustituir (docs/ux/05, claves `let.pegar.*`). */

const renglones = (n: number): string => (n === 1 ? '1 renglón' : `${n} renglones`)

export const TEXTO_PEGAR = {
  titulo: 'Pega la letra',
  etiquetaArea: 'Letra',
  ayuda:
    'Una línea de la canción por renglón. Deja un renglón en blanco entre estrofas si quieres. Te avisaremos de los que no parecen cantarse, como «[Estribillo]» o «(x2)».',
  contador: (n: number): string =>
    `${n === 1 ? '1 línea' : `${n} líneas`} · se sincronizarán en el editor`,
  lrc: 'Hemos detectado tiempos de sincronía y los conservaremos.',
  ignoradas: (n: number): string => `Ignoraremos ${renglones(n)} sin tiempo.`,
  demasiado:
    'Este texto es demasiado largo para ser una letra. Comprueba que has pegado solo la letra de la canción.',
  volver: 'Volver a los resultados'
} as const

/** Limpieza de la letra pegada (`let.limpieza.*`). */
export const TEXTO_LIMPIEZA = {
  encontrados: (n: number): string =>
    n === 1
      ? 'Hay 1 renglón que no parece cantarse tal cual.'
      : `Hay ${n} renglones que no parecen cantarse tal cual.`,
  revisar: 'Revisar',
  ocultar: 'Ocultar',
  accion: {
    seccion: () => 'Quitar: nombre de sección',
    credito: () => 'Quitar: crédito o enlace',
    repetirVerso: (n: number) => `Escribir el verso ${n} veces`,
    repetirEstrofa: (n: number) => `Escribir la estrofa ${n} veces`
  },
  aplicar: (n: number): string => (n === 1 ? 'Aplicar 1 cambio' : `Aplicar ${n} cambios`),
  hecho: (n: number): string => (n === 1 ? '1 cambio aplicado.' : `${n} cambios aplicados.`),
  deshacer: 'Deshacer'
} as const

export const TEXTO_IMPORTAR = {
  errorArchivo: 'Este archivo no contiene letra que podamos leer.',
  errorLeer: 'No se pudo leer el archivo.',
  ignoradas: (n: number): string => `Hemos ignorado ${renglones(n)} sin tiempo del archivo.`
} as const

export const TEXTO_SUSTITUIR = {
  titulo: '¿Sustituir la letra actual?',
  conSincronia: 'Perderás la sincronía que hayas hecho.',
  sinSincronia: 'Se reemplazará el texto que tienes ahora.',
  reparto: 'También se perderá quién canta cada línea (se conservan los nombres de los cantantes).',
  cancelar: 'Cancelar',
  sustituir: 'Sustituir'
} as const
