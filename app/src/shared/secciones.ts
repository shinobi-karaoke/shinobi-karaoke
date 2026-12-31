/** Partes de una canción (propuesta 052). Aparte para que el esquema de la letra no dependa de sus cálculos. */
export const SECCIONES = ['intro', 'estrofa', 'estribillo', 'puente', 'final'] as const
export type Seccion = (typeof SECCIONES)[number]
