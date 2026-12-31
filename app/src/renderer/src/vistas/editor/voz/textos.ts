/** «Sincronizar con la voz» y «Marcar el inicio» (docs/ux/06 · Funciones opcionales). */
export const VZ = {
  titulo: 'Sincronizar con la voz',
  ayuda:
    'Escucha la canción y marca cuándo se canta cada palabra. Respeta las palabras y los fines que pusiste a mano, y puedes deshacerlo.',
  boton: 'Sincronizar con la voz',
  espera: 'Esperando a que termine otra canción…',
  preparando: 'Preparando…',
  escuchando: (pct: number) => `Escuchando la voz… ${String(pct)} %`,
  cancelar: 'Cancelar',
  pide: 'Marca cada palabra por ti escuchando la voz, sin hacerlo a mano.',
  sinLetra: 'Añade la letra para poder sincronizarla.',
  sinVoz: 'La voz de esta canción aún no está separada.',
  hecho: (n: number, dudosas: number) =>
    (n === 1 ? 'Se sincronizó 1 línea.' : `Se sincronizaron ${String(n)} líneas.`) +
    (dudosas === 0
      ? ''
      : dudosas === 1
        ? ' Hay 1 dudosa: escúchala con «Revisar».'
        : ` Hay ${String(dudosas)} dudosas: escúchalas con «Revisar».`),
  nada: 'La letra ya coincidía con la voz.',
  deshacer: 'Deshacer',
  error: 'No se pudo sincronizar con la voz. La letra sigue como estaba.',
  idioma: 'Esta canción está en un idioma que la app todavía no sabe escuchar.',
  memoria: 'No hay memoria suficiente. Cierra otros programas y vuelve a intentarlo.',

  sinPista: 'Esta canción no tiene pista de voz',
  inicioAyuda:
    'Para ajustar la letra, reproduce la canción y pulsa el botón justo cuando empiece la primera línea. Se mueve la letra entera.',
  inicioBoton: 'Marcar el inicio',
  inicioHecho: 'La letra empieza donde marcaste.',
  inicioLejos:
    'La primera línea queda a más de 30 segundos. Ajusta su inicio en la línea de tiempo.',
  inicioPrimera: 'Marcada la primera línea. Para las demás, usa «Sincronizar al ritmo».',
  inicioSinLetra: 'Esta canción aún no tiene letra.'
} as const
