const plural = (n: number): string => (n === 1 ? '1 canción' : `${String(n)} canciones`)

/** «Crear tema con la portada» (spec 11, claves `tpor.*`). */
export const TPOR = {
  menu: 'Crear tema con la portada…',
  titulo: 'Crear tema con la portada',
  sinImagen: 'Esta canción no tiene portada. Elige una imagen para empezar.',
  elegir: 'Elegir una imagen…',
  otra: 'Elegir otra imagen…',
  ayuda: 'Arrastra la imagen para que su texto no quede detrás de la letra.',
  mesa: 'Encuadre del fondo. Muévelo con las flechas y acércalo con más y menos.',
  combinacion: 'Combinación de colores',
  pareja: (n: number, a: string, b: string): string =>
    `Combinación ${String(n)}: sombras ${a}, luces ${b}`,
  sombras: 'Sombras',
  luces: 'Luces',
  barrido: 'Color del barrido',
  oscurecer: 'Oscurecer',
  bien: (r: string): string => `Se lee bien: contraste ${r} a 1.`,
  mal: (r: string): string =>
    `Cuesta leerla: contraste ${r} a 1. Oscurece más el fondo o cambia el color del barrido.`,
  nombre: 'Nombre del tema',
  usar: 'Usarlo en',
  disco: (album: string): string => `Todo el disco «${album}»`,
  cancion: 'Solo esta canción',
  nada: 'Ninguna, solo guardar el tema',
  discoAyuda: 'Las canciones con un aspecto elegido a mano lo conservan.',
  crear: 'Crear tema',
  creando: 'Creando el tema…',
  hecho: (tema: string, n: number): string =>
    n === 0 ? `Tema «${tema}» creado.` : `Tema «${tema}» creado y puesto en ${plural(n)}.`,
  errorCrear: 'No se pudo crear el tema.',
  errorAplicar: (tema: string): string =>
    `El tema «${tema}» está creado, pero no se pudo poner. Aplícalo desde la Biblioteca.`
} as const
