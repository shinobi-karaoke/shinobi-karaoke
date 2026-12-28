import { join } from 'node:path'
import {
  archivoHistorialSchema,
  MAX_HISTORIAL,
  type EntradaHistorial
} from '../../shared/historial'
import { escribirJsonAtomico, leerVersionado } from '../persistencia'
import type { RegistroApp } from '../registro'

/** Único escritor de `biblioteca/historial.json` (ADR 0044). */
export class ServicioHistorial {
  private cola: Promise<unknown> = Promise.resolve()

  private constructor(
    private readonly ruta: string,
    private entradas: EntradaHistorial[],
    private readonly soloLectura: boolean,
    private readonly alCambiar: (entradas: EntradaHistorial[]) => void,
    private readonly ahora: () => Date
  ) {}

  static async abrir(o: {
    dirBiblioteca: string
    registro: RegistroApp
    alCambiar?: (entradas: EntradaHistorial[]) => void
    ahora?: () => Date
  }): Promise<ServicioHistorial> {
    const ruta = join(o.dirBiblioteca, 'historial.json')
    const { datos, soloLectura } = await leerVersionado(
      ruta,
      archivoHistorialSchema,
      o.registro,
      'historial'
    )
    return new ServicioHistorial(
      ruta,
      datos?.entradas ?? [],
      soloLectura,
      o.alCambiar ?? (() => undefined),
      o.ahora ?? (() => new Date())
    )
  }

  obtener(): EntradaHistorial[] {
    return this.entradas
  }

  anotar(cancion: string, canta?: string): Promise<void> {
    const entrada = { cancion, fecha: this.ahora().toISOString(), ...(canta ? { canta } : {}) }
    return this.escribir((e) => [...e, entrada].slice(-MAX_HISTORIAL))
  }

  borrar(): Promise<void> {
    return this.escribir(() => [])
  }

  private escribir(cambio: (e: EntradaHistorial[]) => EntradaHistorial[]): Promise<void> {
    const turno = this.cola.then(async () => {
      if (this.soloLectura) return
      const nuevas = cambio(this.entradas)
      await escribirJsonAtomico(this.ruta, { esquema: 1, entradas: nuevas })
      this.entradas = nuevas
      this.alCambiar(nuevas)
    })
    this.cola = turno.catch(() => undefined)
    return turno
  }
}
