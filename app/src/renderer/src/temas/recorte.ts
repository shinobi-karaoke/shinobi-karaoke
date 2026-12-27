import { useState } from 'react'

export const TEMAS_A_LA_VISTA = 5

/** Los primeros temas y, aunque caigan más abajo, los que no se pueden perder de vista. */
export function recortar<T extends { id: string }>(
  temas: readonly T[],
  siempre: readonly (string | null | undefined)[]
): T[] {
  // Esconder uno solo no ahorra sitio: el botón ocupa lo mismo.
  if (temas.length <= TEMAS_A_LA_VISTA + 1) return [...temas]
  return temas.filter((t, i) => i < TEMAS_A_LA_VISTA || siempre.includes(t.id))
}

/** Lista de temas recortada, con su «Ver todos» (ux/08 y ux/11). */
export function useRecorte<T extends { id: string }>(
  temas: readonly T[],
  siempre: readonly (string | null | undefined)[]
) {
  const [todos, setTodos] = useState(false)
  const recortados = recortar(temas, siempre)
  return {
    visibles: todos ? [...temas] : recortados,
    todos,
    setTodos,
    /** Hay algo que esconder. */
    recortable: recortados.length < temas.length
  }
}
