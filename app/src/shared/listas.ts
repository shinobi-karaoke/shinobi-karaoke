import { z } from 'zod'
import { claveNombreTema, normalizarNombreTema } from './identidad'

/** Listas de reproducción (ADR 0043). «Favoritos» es una más, con id fijo. */
export const ID_FAVORITOS = 'favoritos'
export const MAX_NOMBRE_LISTA = 60
export const MAX_LISTAS = 500
export const MAX_CANCIONES_LISTA = 5000

const idCancion = z.string().min(1).max(200)
const canciones = z.array(idCancion).max(MAX_CANCIONES_LISTA)
export const nombreListaSchema = z
  .string()
  .max(200)
  .transform(normalizarNombreTema)
  .pipe(z.string().min(1).max(MAX_NOMBRE_LISTA))
const idLista = z.union([z.literal(ID_FAVORITOS), z.uuid()])

export const listaSchema = z.object({ id: idLista, nombre: nombreListaSchema, canciones })
export type Lista = z.infer<typeof listaSchema>
export const listasSchema = z.array(listaSchema).max(MAX_LISTAS)
export const archivoListasSchema = z.object({ esquema: z.literal(1), listas: listasSchema })

export const operacionListaSchema = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('crear'), nombre: nombreListaSchema, canciones }),
  z.strictObject({ tipo: z.literal('renombrar'), id: z.uuid(), nombre: nombreListaSchema }),
  z.strictObject({ tipo: z.literal('eliminar'), id: z.uuid() }),
  z.strictObject({ tipo: z.literal('agregar'), id: idLista, canciones }),
  z.strictObject({ tipo: z.literal('quitar'), id: idLista, canciones }),
  /** Pone la canción delante de otra de la lista; `null`, al final. */
  z.strictObject({
    tipo: z.literal('mover'),
    id: idLista,
    cancion: idCancion,
    antesDe: idCancion.nullable()
  })
])
export type OperacionLista = z.infer<typeof operacionListaSchema>

const favoritos = (canciones: string[] = []): Lista => ({
  id: ID_FAVORITOS,
  nombre: 'Favoritos',
  canciones
})

/** Con «Favoritos» siempre la primera, y sin listas ni canciones repetidas. */
export function ordenarListas(listas: readonly Lista[]): Lista[] {
  const unicas = new Map<string, Lista>(
    listas.map((l) => [l.id, { ...l, canciones: [...new Set(l.canciones)] }])
  )
  const fav = favoritos(unicas.get(ID_FAVORITOS)?.canciones)
  unicas.delete(ID_FAVORITOS)
  return [fav, ...unicas.values()]
}

export function nombreDeListaRepetido(
  nombre: string,
  listas: readonly Pick<Lista, 'id' | 'nombre'>[],
  excepto?: string
): boolean {
  const clave = claveNombreTema(nombre)
  return listas.some((l) => l.id !== excepto && claveNombreTema(l.nombre) === clave)
}

export class ErrorLista extends Error {}

/** Aplica una operación sin mutar. `nuevoId` solo se usa al crear. */
export function aplicarALista(
  listas: readonly Lista[],
  op: OperacionLista,
  nuevoId: () => string
): Lista[] {
  if (op.tipo === 'crear') {
    if (nombreDeListaRepetido(op.nombre, listas)) throw new ErrorLista('Ya hay una con ese nombre.')
    if (listas.length >= MAX_LISTAS) throw new ErrorLista('Hay demasiadas listas.')
    return ordenarListas([
      ...listas,
      { id: nuevoId(), nombre: op.nombre, canciones: [...op.canciones] }
    ])
  }
  const lista = listas.find((l) => l.id === op.id)
  if (!lista) throw new ErrorLista('Esa lista ya no existe.')
  if (op.tipo === 'eliminar') return listas.filter((l) => l !== lista)
  const con = (cambio: Partial<Lista>): Lista[] =>
    listas.map((l) => (l === lista ? { ...l, ...cambio } : l))
  switch (op.tipo) {
    case 'renombrar':
      if (nombreDeListaRepetido(op.nombre, listas, op.id))
        throw new ErrorLista('Ya hay una con ese nombre.')
      return con({ nombre: op.nombre })
    case 'agregar': {
      const canciones = [...new Set([...lista.canciones, ...op.canciones])]
      if (canciones.length > MAX_CANCIONES_LISTA) throw new ErrorLista('La lista está llena.')
      return con({ canciones })
    }
    case 'quitar':
      return con({ canciones: lista.canciones.filter((c) => !op.canciones.includes(c)) })
    case 'mover': {
      if (!lista.canciones.includes(op.cancion) || op.antesDe === op.cancion) return [...listas]
      const resto = lista.canciones.filter((c) => c !== op.cancion)
      const i = op.antesDe === null ? -1 : resto.indexOf(op.antesDe)
      resto.splice(i < 0 ? resto.length : i, 0, op.cancion)
      return con({ canciones: resto })
    }
  }
}

/** Une las listas de una copia por nombre; `ids` lleva cada canción de la copia a la de aquí. */
export function unirListas(
  locales: readonly Lista[],
  importadas: readonly Lista[],
  ids: ReadonlyMap<string, string>,
  nuevoId: () => string
): Lista[] {
  let r = ordenarListas(locales)
  for (const l of importadas) {
    const canciones = l.canciones.flatMap((c) => ids.get(c) ?? [])
    if (canciones.length === 0) continue
    const clave = claveNombreTema(l.nombre)
    const destino =
      l.id === ID_FAVORITOS
        ? r[0]
        : r.find((x) => x.id !== ID_FAVORITOS && claveNombreTema(x.nombre) === clave)
    try {
      r = aplicarALista(
        r,
        destino
          ? { tipo: 'agregar', id: destino.id, canciones }
          : { tipo: 'crear', nombre: l.nombre, canciones },
        nuevoId
      )
    } catch (e) {
      // Llena o con un nombre reservado: las demás listas siguen.
      if (!(e instanceof ErrorLista)) throw e
    }
  }
  return r
}
