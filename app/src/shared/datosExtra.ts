import { z } from 'zod'
import { claveTexto } from './identidad'

/**
 * Datos opcionales de una canción (ADR 0039): invitados, año, género y etiquetas. Se guardan en
 * `metadatos` y son tolerantes: ausentes o ilegibles, la canción se lee igual.
 */

export const MAX_INVITADOS_CANCION = 10
export const MAX_ETIQUETAS = 20
export const MAX_ETIQUETA = 40
export const MAX_GENERO = 60

const texto = (max: number) => z.string().trim().min(1).max(max)
const formas = {
  invitados: z.array(texto(200)).max(MAX_INVITADOS_CANCION),
  anio: z.number().int().min(1000).max(2100).nullable(),
  genero: texto(MAX_GENERO).nullable(),
  etiquetas: z.array(texto(MAX_ETIQUETA)).max(MAX_ETIQUETAS)
}

/** Al editar: lo que falta no se toca; `null` o la lista vacía lo quitan. */
export const camposExtraEditables = {
  invitados: formas.invitados.optional(),
  anio: formas.anio.optional(),
  genero: formas.genero.optional(),
  etiquetas: formas.etiquetas.optional()
}
/** Al leer de disco. */
export const camposExtraGuardados = {
  invitados: formas.invitados.optional().catch(undefined),
  anio: formas.anio.optional().catch(undefined),
  genero: formas.genero.optional().catch(undefined),
  etiquetas: formas.etiquetas.optional().catch(undefined)
}
export const datosExtraSchema = z.object(camposExtraEditables)
export type DatosExtra = z.infer<typeof datosExtraSchema>
export const CLAVES_EXTRA = ['invitados', 'anio', 'genero', 'etiquetas'] as const

/** Solo los datos opcionales presentes. */
export function extraDe(m: DatosExtra): DatosExtra {
  return Object.fromEntries(
    CLAVES_EXTRA.flatMap((k) => (m[k] === undefined ? [] : [[k, m[k]]]))
  ) as DatosExtra
}

/** Añade a una lista sin repetir (ni por mayúsculas) y sin pasar del máximo. */
export function anadirALista(
  lista: readonly string[],
  nuevos: readonly string[],
  max: number
): string[] {
  const salida = [...lista]
  const claves = new Set(lista.map(claveTexto))
  for (const crudo of nuevos) {
    const valor = crudo.replace(/\s+/g, ' ').trim()
    const clave = claveTexto(valor)
    if (clave === null || claves.has(clave) || salida.length >= max) continue
    claves.add(clave)
    salida.push(valor)
  }
  return salida
}

const enumerar = (nombres: readonly string[]): string =>
  nombres.length < 2
    ? (nombres[0] ?? '')
    : `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)!}`

/** «Artista ft. Invitado y Otro». Si el propio artista figura como invitado, no se repite. */
export function artistaConInvitados(artista: string, invitados: readonly string[] = []): string {
  const otros = invitados.filter((i) => claveTexto(i) !== claveTexto(artista))
  if (otros.length === 0) return artista
  return `${artista}${artista ? ' ' : ''}ft. ${enumerar(otros)}`
}

/**
 * «Nombre ft. Otro, Más» repartido. `null` si no hay «ft», «feat» ni «featuring». Dentro de los invitados
 * separan la coma y «&»; «y» no, porque puede ser parte del nombre de un dúo.
 */
export function repartirInvitados(
  artista: string
): { artista: string; invitados: string[] } | null {
  const m = /^(.+?)\s*[([]?\s*\b(?:ft|feat|featuring)\b\.?\s+(.+?)\s*[)\]]?$/i.exec(artista.trim())
  if (!m) return null
  const invitados = anadirALista([], m[2]!.split(/\s*[,&]\s*/), MAX_INVITADOS_CANCION)
  return invitados.length > 0 ? { artista: m[1]!.trim(), invitados } : null
}
