import type { Calidad, Cancion, Letra } from '../../shared'
import { calcularCalidad, huellaCalidad } from '../../shared/calidad'
import type { HuecoVoz } from '../../shared/letra'
import {
  lineasParaSincronizar,
  type LineaAlineada,
  type PalabraOida,
  type ResultadoSincronizar
} from '../../shared/sincronia'
import type { PalabraDudosa } from '../../shared/letras/palabraOida'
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
  /**
   * Lo que devolvió cada escucha de la preparación, por sus líneas: antes de elegir la letra se alinean
   * varias, y solo cuenta la que se aplica.
   */
  private readonly escuchas = new WeakMap<readonly LineaAlineada[], ResultadoSincronizar>()

  constructor(private readonly deps: DependenciasCalidad) {}

  recordar(r: ResultadoSincronizar): void {
    this.escuchas.set(r.lineas, r)
  }

  /**
   * Al terminar de sincronizar en la preparación: guarda la voz sin letra y la nota. Sin tarjeta gráfica no hay
   * segunda escucha. Nunca hace fallar la preparación.
   */
  async trasSincronizar(
    id: string,
    sincronia: {
      escuchada: readonly LineaAlineada[]
      aplicada: readonly LineaAlineada[]
      antes: Letra
    },
    señal?: AbortSignal
  ): Promise<void> {
    const { escuchada, aplicada, antes } = sincronia
    const escucha = this.escuchas.get(escuchada)
    if (!escucha) return
    const r: ResultadoSincronizar = { ...escucha, lineas: [...aplicada] }
    // Los tiempos que traía el `.lrc` también dicen dónde empieza cada línea.
    const inicios = new Map<string, number>()
    for (const l of antes.origen === 'manual' ? [] : antes.lineas)
      if (l.inicio_ms !== null && l.origen_palabras !== 'auto')
        inicios.set(l.id, l.inicio_ms + antes.offset_ms)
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

  /**
   * El usuario comprobó una palabra dudosa. Cambiarla no toca los tiempos, así que la nota sigue valiendo para
   * la letra nueva; si la guardada ya es otra, no se escribe nada.
   */
  async comprobadas(id: string, huella: string, palabras: PalabraDudosa[]): Promise<void> {
    const cancion = this.deps.biblioteca.obtener(id)
    if (!cancion?.calidad || !cancion.letra || huellaCalidad(cancion.letra) !== huella) return
    const calidad = { ...cancion.calidad, huella }
    if (palabras.length > 0) calidad.palabras = palabras
    else delete calidad.palabras
    await this.deps.biblioteca.actualizar(id, { calidad })
  }

  private letra(id: string): Letra | null {
    const letra = this.deps.biblioteca.obtener(id)?.letra
    return letra?.lineas.some((l) => l.tipo === 'linea' && l.inicio_ms !== null) ? letra : null
  }
}
