import type { Calidad, Cancion, Letra } from '../../shared'
import { calcularCalidad } from '../../shared/calidad'
import type { HuecoVoz } from '../../shared/letra'
import {
  lineasParaSincronizar,
  type PalabraOida,
  type ResultadoSincronizar
} from '../../shared/sincronia'
import type { LineaTexto } from './servicio'

export interface DependenciasCalidad {
  biblioteca: {
    obtener(id: string): Cancion | null
    actualizar(id: string, parche: { calidad: Calidad }): Promise<unknown>
  }
  voz: {
    disponible(tarea: 'sincronizar' | 'transcribir'): boolean
    sincronizar(
      id: string,
      lineas: readonly LineaTexto[],
      señal?: AbortSignal
    ): Promise<ResultadoSincronizar>
    escucharPalabras(id: string, señal?: AbortSignal): Promise<PalabraOida[]>
  }
  ponerVozSinLetra(id: string, huecos: readonly HuecoVoz[]): Promise<void>
  /** Escuchar dos veces cuesta segundos con tarjeta gráfica y minutos sin ella. */
  hayTarjeta(): boolean
  ahora?(): Date
  registrar?(nivel: 'info' | 'aviso', mensaje: string): void
}

/** Nota de calidad de una canción (ADR 0049): escucha, compara y la guarda junto a la letra que juzga. */
export class ServicioCalidad {
  /** Lo último que devolvió la sincronía de la preparación, hasta que se valora. */
  private readonly recientes = new Map<
    string,
    { r: ResultadoSincronizar; inicios: Map<string, number> }
  >()

  constructor(private readonly deps: DependenciasCalidad) {}

  recordar(id: string, r: ResultadoSincronizar): void {
    // Aún no se ha aplicado: la letra trae los tiempos de su `.lrc`, que también dicen dónde empieza cada línea.
    const letra = this.letra(id)
    const inicios = new Map<string, number>()
    for (const l of letra?.origen === 'manual' ? [] : (letra?.lineas ?? []))
      if (l.inicio_ms !== null && l.origen_palabras !== 'auto')
        inicios.set(l.id, l.inicio_ms + letra!.offset_ms)
    this.recientes.set(id, { r, inicios })
  }

  /**
   * Al terminar de sincronizar en la preparación: guarda la voz sin letra y la nota. Sin tarjeta gráfica no hay
   * segunda escucha. Nunca hace fallar la preparación.
   */
  async trasSincronizar(id: string, señal?: AbortSignal): Promise<void> {
    const reciente = this.recientes.get(id)
    this.recientes.delete(id)
    if (!reciente) return
    const { r, inicios } = reciente
    try {
      await this.deps.ponerVozSinLetra(id, r.sin_letra)
      await this.valorar(id, {
        sincronia: r,
        iniciosLrc: inicios,
        segunda: this.deps.hayTarjeta(),
        señal
      })
    } catch (e) {
      const codigo = String((e as { codigo?: string }).codigo ?? e)
      if (codigo !== 'CANCELADO') this.deps.registrar?.('aviso', `${id}: sin nota: ${codigo}`)
    }
  }

  /** Calcula y guarda la nota de la letra guardada. `null`: no hay líneas que se puedan juzgar. */
  async valorar(
    id: string,
    o: {
      sincronia?: ResultadoSincronizar
      iniciosLrc?: ReadonlyMap<string, number>
      segunda?: boolean
      señal?: AbortSignal | undefined
    } = {}
  ): Promise<Calidad | null> {
    const letra = this.letra(id)
    if (!letra) return null
    const r =
      o.sincronia ?? (await this.deps.voz.sincronizar(id, lineasParaSincronizar(letra), o.señal))
    let oidas: PalabraOida[] | null = null
    if (o.segunda !== false && this.deps.voz.disponible('transcribir')) {
      try {
        oidas = await this.deps.voz.escucharPalabras(id, o.señal)
      } catch (e) {
        // Sin la segunda escucha queda la confianza de la sincronía.
        if ((e as { codigo?: string }).codigo === 'CANCELADO') throw e
        this.deps.registrar?.(
          'aviso',
          `${id}: sin segunda escucha: ${String((e as { codigo?: string }).codigo ?? e)}`
        )
      }
    }
    const cancion = this.deps.biblioteca.obtener(id)
    if (!cancion) return null
    // Se juzga la letra que se escuchó: si cambió entretanto, su huella ya no coincide y la nota no sale.
    const nota = calcularCalidad(letra, {
      duracionMs: cancion.metadatos.duracion_ms,
      alineadas: r.lineas,
      oidas,
      sinLetra: r.sin_letra,
      silencios: r.silencios,
      ...(o.iniciosLrc ? { iniciosLrc: o.iniciosLrc } : {})
    })
    if (!nota) return null
    const calidad: Calidad = {
      ...nota,
      fecha: (this.deps.ahora?.() ?? new Date()).toISOString()
    }
    await this.deps.biblioteca.actualizar(id, { calidad })
    this.deps.registrar?.('info', `${id}: nota ${calidad.nota} (tramos=${calidad.tramos.length})`)
    return calidad
  }

  private letra(id: string): Letra | null {
    const letra = this.deps.biblioteca.obtener(id)?.letra
    return letra?.lineas.some((l) => l.tipo === 'linea' && l.inicio_ms !== null) ? letra : null
  }
}
