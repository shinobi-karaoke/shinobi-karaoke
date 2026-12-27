import { z } from 'zod'

/**
 * Sala para pedir canciones desde el celular (ADR 0038): reglas y mensajes, sin nada de Node, Electron ni el
 * navegador. Los usan la app (red local), la página del celular y, más adelante, el servidor en línea.
 */

export const MAX_INVITADOS = 60
export const MAX_POR_INVITADO = 5
export const MAX_PETICIONES = 100
export const MAX_NOMBRE = 24
/** Sin 0, O, 1, I ni L: se dictan y se copian mal. */
export const LETRAS_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const LARGO_CODIGO = 6

export const MODOS_SALA = ['directo', 'aprobar'] as const
export type ModoSala = (typeof MODOS_SALA)[number]

export const ERRORES_SALA = [
  'CODIGO_INCORRECTO',
  'DEMASIADOS_INTENTOS',
  'NOMBRE_NO_VALIDO',
  'SALA_LLENA',
  'FUERA',
  'PETICIONES_CERRADAS',
  'LIMITE',
  'CANCION_NO_DISPONIBLE',
  'NO_ENCONTRADA',
  'COLA_LLENA',
  'NO_VALIDO'
] as const
export type CodigoErrorSala = (typeof ERRORES_SALA)[number]

export class ErrorSala extends Error {
  constructor(readonly codigo: CodigoErrorSala) {
    super(codigo)
    this.name = 'ErrorSala'
  }
}

// --- Mensajes ----------------------------------------------------------------------------------------

export const entrarSchema = z.strictObject({
  codigo: z.string().max(20),
  nombre: z.string().max(100)
})
export const pedirSchema = z.strictObject({ cancionId: z.string().min(1).max(64) })
export const retirarSchema = z.strictObject({ id: z.string().min(1).max(64) })

export const cancionSalaSchema = z.object({
  id: z.string(),
  titulo: z.string(),
  artista: z.string(),
  duracionMs: z.number()
})
export type CancionSala = z.infer<typeof cancionSalaSchema>

const enColaSchema = z.object({
  id: z.string(),
  titulo: z.string(),
  artista: z.string(),
  canta: z.string().optional(),
  mia: z.boolean()
})
/** Lo que ve un invitado. */
export const estadoInvitadoSchema = z.object({
  nombre: z.string(),
  acepta: z.boolean(),
  modo: z.enum(MODOS_SALA),
  suena: enColaSchema.nullable(),
  cola: z.array(enColaSchema),
  /** Las suyas que esperan aprobación. */
  esperando: z.array(z.object({ id: z.string(), titulo: z.string(), artista: z.string() })),
  /** Cambia cuando cambian las canciones que se pueden pedir. */
  catalogo: z.number()
})
export type EstadoInvitado = z.infer<typeof estadoInvitadoSchema>

/** Lo que ve quien organiza. */
export const estadoSalaSchema = z.object({
  codigo: z.string(),
  /** Direcciones de este equipo, la más probable primero; ya llevan el código. */
  enlaces: z.array(z.string()),
  modo: z.enum(MODOS_SALA),
  acepta: z.boolean(),
  invitados: z.array(z.object({ id: z.string(), nombre: z.string() })),
  peticiones: z.array(
    z.object({ id: z.string(), titulo: z.string(), artista: z.string(), nombre: z.string() })
  )
})
export type EstadoSala = z.infer<typeof estadoSalaSchema>

export const ajustesSalaSchema = z.strictObject({
  modo: z.enum(MODOS_SALA).optional(),
  acepta: z.boolean().optional()
})
export type AjustesSala = z.infer<typeof ajustesSalaSchema>

// --- Reglas ------------------------------------------------------------------------------------------

export interface EntradaColaSala {
  id: string
  titulo: string
  artista: string
  canta?: string
}
/** Lo que la sala necesita de quien reproduce. */
export interface PuertoSala {
  catalogo(): readonly CancionSala[]
  cola(): { suena: EntradaColaSala | null; pendientes: readonly EntradaColaSala[] }
  /** Agrega al final y devuelve el id de la entrada. */
  agregar(cancionId: string, canta: string): Promise<string>
  quitar(entradaId: string): Promise<void>
}

interface Invitado {
  id: string
  token: string
  nombre: string
  /** Entradas de la cola que pidió. */
  entradas: Set<string>
}
interface Peticion {
  id: string
  invitadoId: string
  cancion: CancionSala
}

/** Nombre limpio: sin caracteres de control ni espacios repetidos. */
export function limpiarNombre(nombre: string): string {
  return nombre
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export const normalizarCodigo = (codigo: string): string =>
  codigo.toUpperCase().replace(/[^A-Z0-9]/g, '')

export class Sala {
  private readonly invitados = new Map<string, Invitado>()
  private peticiones: Peticion[] = []
  /** Reservas mientras `agregar` responde: el tope por persona vale también con dos toques seguidos. */
  private readonly enCurso = new Map<string, number>()
  private modo: ModoSala = 'directo'
  private acepta = true
  private catalogo = 1

  constructor(
    private readonly codigo: string,
    private readonly puerto: PuertoSala,
    private readonly nuevoId: () => string,
    private readonly alCambiar: () => void = () => undefined
  ) {}

  entrar(codigo: string, nombre: string): string {
    if (normalizarCodigo(codigo) !== this.codigo) throw new ErrorSala('CODIGO_INCORRECTO')
    const limpio = limpiarNombre(nombre)
    if (!limpio || [...limpio].length > MAX_NOMBRE) throw new ErrorSala('NOMBRE_NO_VALIDO')
    if (this.invitados.size >= MAX_INVITADOS) throw new ErrorSala('SALA_LLENA')
    const invitado: Invitado = {
      id: this.nuevoId(),
      token: this.nuevoId(),
      nombre: this.nombreLibre(limpio),
      entradas: new Set()
    }
    this.invitados.set(invitado.token, invitado)
    this.alCambiar()
    return invitado.token
  }

  canciones(token: string): readonly CancionSala[] {
    this.exigir(token)
    return this.puerto.catalogo()
  }

  estadoDe(token: string): EstadoInvitado {
    const yo = this.exigir(token)
    const { suena, pendientes } = this.puerto.cola()
    const ver = (e: EntradaColaSala) => ({
      id: e.id,
      titulo: e.titulo,
      artista: e.artista,
      ...(e.canta ? { canta: e.canta } : {}),
      mia: yo.entradas.has(e.id)
    })
    return {
      nombre: yo.nombre,
      acepta: this.acepta,
      modo: this.modo,
      suena: suena && ver(suena),
      cola: pendientes.map(ver),
      esperando: this.peticiones
        .filter((p) => p.invitadoId === yo.id)
        .map((p) => ({ id: p.id, titulo: p.cancion.titulo, artista: p.cancion.artista })),
      catalogo: this.catalogo
    }
  }

  async pedir(token: string, cancionId: string): Promise<'en_cola' | 'esperando'> {
    const yo = this.exigir(token)
    if (!this.acepta) throw new ErrorSala('PETICIONES_CERRADAS')
    const cancion = this.puerto.catalogo().find((c) => c.id === cancionId)
    if (!cancion) throw new ErrorSala('CANCION_NO_DISPONIBLE')
    if (this.enEspera(yo) >= MAX_POR_INVITADO) throw new ErrorSala('LIMITE')
    if (this.modo === 'aprobar') {
      if (this.peticiones.length >= MAX_PETICIONES) throw new ErrorSala('COLA_LLENA')
      this.peticiones.push({ id: this.nuevoId(), invitadoId: yo.id, cancion })
      this.alCambiar()
      return 'esperando'
    }
    await this.agregar(yo, cancionId)
    return 'en_cola'
  }

  /** Quien pidió una canción puede retirarla mientras no suene. */
  async retirar(token: string, id: string): Promise<void> {
    const yo = this.exigir(token)
    const i = this.peticiones.findIndex((p) => p.id === id && p.invitadoId === yo.id)
    if (i >= 0) {
      this.peticiones.splice(i, 1)
      this.alCambiar()
      return
    }
    const mia = yo.entradas.has(id) && this.puerto.cola().pendientes.some((e) => e.id === id)
    if (!mia) throw new ErrorSala('NO_ENCONTRADA')
    await this.puerto.quitar(id)
    yo.entradas.delete(id)
  }

  // --- Quien organiza ---

  estado(enlaces: string[]): EstadoSala {
    const nombres = new Map([...this.invitados.values()].map((i) => [i.id, i.nombre]))
    return {
      codigo: this.codigo,
      enlaces,
      modo: this.modo,
      acepta: this.acepta,
      invitados: [...nombres].map(([id, nombre]) => ({ id, nombre })),
      peticiones: this.peticiones.map((p) => ({
        id: p.id,
        titulo: p.cancion.titulo,
        artista: p.cancion.artista,
        nombre: nombres.get(p.invitadoId) ?? ''
      }))
    }
  }

  configurar(ajustes: AjustesSala): void {
    this.modo = ajustes.modo ?? this.modo
    this.acepta = ajustes.acepta ?? this.acepta
    this.alCambiar()
  }

  async resolver(peticionId: string, aprobar: boolean): Promise<void> {
    const peticion = this.peticiones.find((p) => p.id === peticionId)
    if (!peticion) throw new ErrorSala('NO_ENCONTRADA')
    const invitado = [...this.invitados.values()].find((i) => i.id === peticion.invitadoId)
    this.peticiones = this.peticiones.filter((p) => p !== peticion)
    try {
      if (aprobar && invitado) await this.agregar(invitado, peticion.cancion.id)
    } catch (e) {
      this.peticiones.unshift(peticion)
      throw e
    } finally {
      this.alCambiar()
    }
  }

  /** Lo que ya está en la cola se queda: lo quita quien organiza si quiere. */
  expulsar(invitadoId: string): void {
    for (const [token, i] of this.invitados) if (i.id === invitadoId) this.invitados.delete(token)
    this.peticiones = this.peticiones.filter((p) => p.invitadoId !== invitadoId)
    this.alCambiar()
  }

  catalogoCambiado(): void {
    this.catalogo++
  }

  // --- internos ---

  private exigir(token: string): Invitado {
    const i = this.invitados.get(token)
    if (!i) throw new ErrorSala('FUERA')
    return i
  }

  private async agregar(yo: Invitado, cancionId: string): Promise<void> {
    this.enCurso.set(yo.id, (this.enCurso.get(yo.id) ?? 0) + 1)
    try {
      yo.entradas.add(await this.puerto.agregar(cancionId, yo.nombre))
    } finally {
      this.enCurso.set(yo.id, (this.enCurso.get(yo.id) ?? 1) - 1)
    }
  }

  private enEspera(yo: Invitado): number {
    const enCola = this.puerto.cola().pendientes.filter((e) => yo.entradas.has(e.id)).length
    return (
      enCola +
      this.peticiones.filter((p) => p.invitadoId === yo.id).length +
      (this.enCurso.get(yo.id) ?? 0)
    )
  }

  /** Dos «Ana» se distinguen: la segunda es «Ana 2». */
  private nombreLibre(nombre: string): string {
    const usados = new Set([...this.invitados.values()].map((i) => i.nombre.toLowerCase()))
    if (!usados.has(nombre.toLowerCase())) return nombre
    let n = 2
    while (usados.has(`${nombre} ${n}`.toLowerCase())) n++
    return `${nombre} ${n}`
  }
}
