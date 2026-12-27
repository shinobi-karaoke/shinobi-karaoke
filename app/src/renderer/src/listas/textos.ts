/** Textos de las listas de reproducción (docs/ux/02, «Mis listas»). */
const n = (c: number): string => (c === 1 ? '1 canción' : `${c} canciones`)

export const LIS = {
  menu: 'Mis listas',
  boton: (lista: string | null): string => (lista === null ? 'Mis listas' : `Lista: ${lista}`),
  todas: 'Todas las canciones',
  opcion: (nombre: string, c: number): string => `${nombre} · ${c}`,
  historial: 'Cantadas hace poco',
  borrarHistorial: 'Borrar el historial…',
  dialogoBorrar: '¿Borrar el historial?',
  cuerpoBorrar: 'Se olvida qué cantaste y cuándo. Tus canciones siguen en la biblioteca.',
  confirmarBorrar: 'Borrar el historial',
  vacioHistorial: 'Aquí saldrán las canciones que vayas cantando.',
  cantada: (veces: number, fecha: string, canta?: string): string =>
    [`Cantada ${fecha}`, canta, veces > 1 ? `${veces} veces` : null].filter(Boolean).join(' · '),
  nueva: 'Nueva lista…',
  recuento: n,
  aLaCola: 'A la cola',
  sinListas: 'Ninguna de estas canciones está lista para cantarse.',
  mas: (nombre: string): string => `Más acciones de la lista «${nombre}»`,
  renombrar: 'Renombrar…',
  eliminar: 'Eliminar la lista…',
  salir: 'Ver todas las canciones',
  vaciaFavoritos: 'Aún no tienes favoritos. Pulsa el corazón de una canción para añadirla.',
  vacia: 'Esta lista está vacía. Añade canciones desde su menú ⋯.',
  sinCoincidencias: 'Ninguna canción de esta lista coincide.',
  anadir: 'Añadir a una lista…',
  quitarDe: (nombre: string): string => `Quitar de «${nombre}»`,
  subir: 'Subir en la lista',
  bajar: 'Bajar en la lista',
  favorita: 'Añadir a Favoritos',
  noFavorita: 'Quitar de Favoritos',
  favoritaAria: (t: string): string => `Favorita: «${t}»`,
  guardarCola: 'Guardar como lista…',
  tituloAnadir: (c: number, titulo?: string): string =>
    titulo ? `Añadir «${titulo}» a una lista` : `Añadir ${n(c)} a una lista`,
  tituloNueva: 'Nueva lista',
  tituloCola: (c: number): string => `Guardar la cola como lista (${n(c)})`,
  tituloRenombrar: 'Renombrar la lista',
  existentes: 'Tus listas',
  nombre: 'Nombre de la lista nueva',
  nombreRenombrar: 'Nombre',
  crear: 'Crear la lista',
  guardar: 'Guardar',
  cancelar: 'Cancelar',
  errorVacio: 'Escribe un nombre.',
  errorRepetido: 'Ya tienes una lista con ese nombre.',
  creada: (nombre: string): string => `Lista «${nombre}» creada.`,
  anadidas: (c: number, nombre: string): string =>
    c === 0 ? `Ya estaba en «${nombre}».` : `${n(c)} en «${nombre}».`,
  error: 'No se pudo guardar el cambio en tus listas.',
  dialogoEliminar: (nombre: string): string => `¿Eliminar la lista «${nombre}»?`,
  cuerpoEliminar: 'Tus canciones siguen en la biblioteca.',
  confirmarEliminar: 'Eliminar la lista'
} as const

/** «hoy», «ayer», «hace 5 días» o la fecha, en hora local. */
export function haceCuanto(fecha: string, ahora: Date = new Date()): string {
  const d = new Date(fecha)
  const dia = (x: Date): number => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 86_400_000
  const dias = dia(ahora) - dia(d)
  if (dias <= 0) return 'hoy'
  if (dias === 1) return 'ayer'
  if (dias < 7) return `hace ${dias} días`
  return `el ${d.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}`
}
