import { join } from 'node:path'
import { z } from 'zod'
import { MAX_CANTA, MAXIMO_PENDIENTES, type EntradaIpc } from '../../shared/sesion'
import { escribirJsonAtomico, leerVersionado } from '../persistencia'
import type { RegistroApp } from '../registro'

const archivoSchema = z.object({
  esquema: z.literal(1),
  entradas: z
    .array(
      z.object({ cancion: z.string().min(1).max(200), canta: z.string().max(MAX_CANTA).optional() })
    )
    .max(MAXIMO_PENDIENTES)
})
type Guardada = z.infer<typeof archivoSchema>['entradas']

/** Las pendientes de la cola en `biblioteca/cola.json`, para ofrecerlas al volver a abrir (ADR 0046). */
export class ColaGuardada {
  private vista = ''

  private constructor(
    private readonly ruta: string,
    private recuperable: Guardada,
    private readonly soloLectura: boolean,
    private readonly registro: RegistroApp
  ) {}

  static async abrir(dirBiblioteca: string, registro: RegistroApp): Promise<ColaGuardada> {
    const ruta = join(dirBiblioteca, 'cola.json')
    const { datos, soloLectura } = await leerVersionado(ruta, archivoSchema, registro, 'cola')
    return new ColaGuardada(ruta, datos?.entradas ?? [], soloLectura, registro)
  }

  /** Cuántas quedaron de la vez anterior y aún se pueden recuperar. */
  cuantas(): number {
    return this.recuperable.length
  }

  /** Cada cambio de las pendientes. La cola vacía del arranque no borra lo recuperable. */
  guardar(pendientes: readonly EntradaIpc[]): void {
    const entradas: Guardada = pendientes.map((e) => ({
      cancion: e.cancionId,
      ...(e.canta ? { canta: e.canta } : {})
    }))
    const clave = JSON.stringify(entradas)
    if (clave === this.vista || (this.vista === '' && entradas.length === 0)) return
    this.vista = clave
    this.recuperable = []
    this.escribir(entradas)
  }

  async recuperar(agregar: (cancion: string, canta?: string) => Promise<unknown>): Promise<number> {
    const entradas = this.recuperable
    this.recuperable = []
    let n = 0
    for (const e of entradas) {
      // Una canción que ya no está o que volvió a borrador se salta.
      if (
        await agregar(e.cancion, e.canta)
          .then(() => true)
          .catch(() => false)
      )
        n++
    }
    if (n === 0) this.escribir([])
    return n
  }

  descartar(): void {
    this.recuperable = []
    this.escribir([])
  }

  private escribir(entradas: Guardada): void {
    if (this.soloLectura) return
    void escribirJsonAtomico(this.ruta, { esquema: 1, entradas }).catch((e: unknown) =>
      this.registro.escribir('aviso', 'cola', `no se pudo guardar: ${String(e)}`)
    )
  }
}
