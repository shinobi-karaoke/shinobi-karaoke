/** Textos de «Imagen o video» (`docs/ux/06-editor.md`, propuesta 048). */
export const T_MEDIO = {
  titulo: 'Imagen o video',
  anadir: 'Añadir imagen o video…',
  ayuda:
    'Mejor en 16:9. Se guarda una copia en tu equipo; el video, sin sonido y hasta 10 minutos.',
  preparando: 'Preparando…',
  cancelar: 'Cancelar',
  ajuste: 'Encuadre',
  llenar: 'Llenar',
  ajustar: 'Ajustar',
  x: 'Horizontal',
  y: 'Vertical',
  zoom: 'Acercar',
  oscurecer: 'Oscurecer',
  cambiar: 'Cambiar…',
  quitar: 'Quitar',
  resumen: { imagen: 'con imagen', video: 'con video' },
  error: {
    formato: 'No podemos leer este archivo. Prueba con otra imagen o video.',
    espacio: 'No queda espacio en el disco para guardar el fondo.',
    otro: 'No se pudo añadir el fondo. Inténtalo otra vez.'
  }
} as const
