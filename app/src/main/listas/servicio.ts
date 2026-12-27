import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { ErrorDatosInvalidos } from '../../shared'
import {
  aplicarALista,
  archivoListasSchema,
  ErrorLista,
  ordenarListas,
  unirListas,
  type Lista,
  type OperacionLista
} from '../../shared/listas'
import { escribirJsonAtomico, leerJson, sistemaReal } from '../persistencia'
import type { RegistroApp } from '../registro'

const MODULO = 'listas'

/** Único escritor de `biblioteca/listas.json` (ADR 0043). */
export class ServicioListas {
  private cola: Promise<unknown> = Promise.resolve()

  private constructor(
    private readonly ruta: string,
    private listas: Lista[],
    private readonly soloLectura: boolean,
    private readonly alCambiar: (listas: Lista[]) => void
  ) {}

  static async abrir(o: {
    dirBiblioteca: string
    registro: RegistroApp
    alCambiar?: (listas: Lista[]) => void
  }): Promise<ServicioListas> {
    const ruta = join(o.dirBiblioteca, 'listas.json')
    const crear = (listas: Lista[], soloLectura = false): ServicioListas =>
      new ServicioListas(ruta, ordenarListas(listas), soloLectura, o.alCambiar ?? (() => undefined))
    const existe = async (r: string): Promise<boolean> => sistemaReal.existe(r)
    if (!(await existe(ruta)) && !(await existe(`${ruta}.bak`))) return crear([])
    // Antes de leer: un archivo más nuevo no puede recuperarse de un `.bak` antiguo, que lo pisaría.
    for (const r of [ruta, `${ruta}.bak`]) {
      const crudo: unknown = await sistemaReal
        .leer(r)
        .then(JSON.parse)
        .catch(() => null)
      if (crudo === null) continue
      const { esquema } = crudo as { esquema?: unknown }
      if (typeof esquema === 'number' && esquema > 1) {
        o.registro.escribir('aviso', MODULO, 'listas.json de un esquema más nuevo; solo lectura')
        return crear([], true)
      }
      break
    }
    const r = await leerJson(ruta, (json) => archivoListasSchema.parse(json))
    if (r.ok) return crear(r.datos.listas)
    o.registro.escribir('error', MODULO, `listas.json inválido (${r.motivo}); se aparta`)
    await sistemaReal.borrar(`${ruta}.danado`).catch(() => undefined)
    await sistemaReal.renombrar(ruta, `${ruta}.danado`).catch(() => undefined)
    return crear([])
  }

  obtener(): Lista[] {
    return this.listas
  }

  cambiar(op: OperacionLista): Promise<Lista[]> {
    return this.escribir((l) => aplicarALista(l, op, randomUUID))
  }

  /** Listas de una copia de seguridad: se unen por nombre. */
  importar(listas: readonly Lista[], ids: ReadonlyMap<string, string>): Promise<Lista[]> {
    return this.escribir((l) => unirListas(l, listas, ids, randomUUID))
  }

  private escribir(cambio: (listas: Lista[]) => Lista[]): Promise<Lista[]> {
    const turno = this.cola.then(async () => {
      if (this.soloLectura) {
        throw new ErrorDatosInvalidos('Las listas son de una versión más nueva de la app.')
      }
      let nuevas: Lista[]
      try {
        nuevas = cambio(this.listas)
      } catch (e) {
        throw e instanceof ErrorLista ? new ErrorDatosInvalidos(e.message) : e
      }
      await escribirJsonAtomico(this.ruta, { esquema: 1, listas: nuevas })
      this.listas = nuevas
      this.alCambiar(nuevas)
      return nuevas
    })
    this.cola = turno.catch(() => undefined)
    return turno
  }
}
