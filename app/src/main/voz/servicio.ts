import { join } from 'node:path'
import {
  detectarIdioma,
  esInstrumental,
  peticionLineas,
  resultadoSincronizarSchema,
  resultadoTranscribirSchema,
  type ArgsAlinear,
  type Cancion,
  type Config,
  type ElementoLetra,
  type FuncionId,
  type IdiomaVoz,
  type LineaAlineada,
  type ResultadoTranscribir
} from '../../shared'
import { funcionesInstaladas } from '../../shared/funciones'
import type { ProgresoVozIpc } from '../../shared/ipc'
import type { ejecutar } from '../trabajos/worker'

type Tarea = ProgresoVozIpc['tarea']
export type LineaTexto = Pick<ElementoLetra, 'id' | 'texto'> & { desde_ms?: number | undefined }

export interface DependenciasVoz {
  /** `rutaVozSeparada` es relativa a la carpeta de la canción. */
  biblioteca: { obtener(id: string): Cancion | null; rutaVozSeparada(id: string): string | null }
  dirBiblioteca: string
  config: { obtener(): Config }
  dirModelos: string
  ejecutar: typeof ejecutar
  /** Espera a que no haya una separación en marcha: las dos llenarían la memoria de la tarjeta. */
  esperarHueco?(señal: AbortSignal): Promise<void>
  emitir?(p: ProgresoVozIpc): void
  registrar?(nivel: 'info' | 'aviso' | 'error', mensaje: string): void
}

export class ErrorVoz extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string
  ) {
    super(mensaje)
  }
}

const COMANDO = { sincronizar: 'alinear-letra', transcribir: 'transcribir-voz' } as const

/**
 * Funciones que escuchan la voz separada (ADR 0047): poner tiempos a la letra y escribirla. Un trabajo a la
 * vez, en orden de llegada. No escribe en la canción: devuelve lo escuchado y decide quien lo pidió.
 */
export class ServicioVoz {
  private cola: Promise<unknown> = Promise.resolve()
  private readonly vivos = new Map<string, { ctl: AbortController; tarea: Tarea }>()

  constructor(private readonly deps: DependenciasVoz) {}

  disponible(tarea: Tarea): boolean {
    return funcionesInstaladas(this.deps.config.obtener()).includes(tarea)
  }

  enUso(id: FuncionId): boolean {
    return [...this.vivos.values()].some((v) => v.tarea === id)
  }

  /** Idioma con el que se escucha: el elegido, el de la letra o español. `null` = uno que no se admite. */
  idiomaDe(cancion: Cancion, lineas: readonly { texto: string }[]): IdiomaVoz | null {
    const elegido = cancion.fuente.eleccion?.idioma
    if (elegido === 'otro') return null
    return elegido ?? detectarIdioma(lineas) ?? 'es'
  }

  async sincronizar(
    cancionId: string,
    lineas: readonly LineaTexto[],
    señal?: AbortSignal
  ): Promise<LineaAlineada[]> {
    const cancion = this.cancion(cancionId)
    const idioma = this.idiomaDe(cancion, lineas)
    if (idioma === null) throw new ErrorVoz('IDIOMA_NO_ADMITIDO', 'Idioma no admitido.')
    const pedidas: ArgsAlinear['lineas'] = peticionLineas(
      lineas.map((l) => ({ ...l, tipo: 'linea' as const })),
      idioma,
      cancion.fuente.eleccion?.mezcla === true
    )
    if (pedidas.length === 0) throw new ErrorVoz('ARGUMENTOS_NO_VALIDOS', 'La letra está vacía.')
    const r = await this.lanzar('sincronizar', cancionId, { lineas: pedidas }, señal)
    return resultadoSincronizarSchema.parse(r).lineas
  }

  async transcribir(cancionId: string, señal?: AbortSignal): Promise<ResultadoTranscribir> {
    const elegido = this.cancion(cancionId).fuente.eleccion?.idioma ?? null
    if (elegido === 'otro') throw new ErrorVoz('IDIOMA_NO_ADMITIDO', 'Idioma no admitido.')
    const r = await this.lanzar('transcribir', cancionId, { idioma: elegido }, señal)
    return resultadoTranscribirSchema.parse(r)
  }

  cancelar(cancionId: string): void {
    this.vivos.get(cancionId)?.ctl.abort()
  }

  cerrar(): void {
    for (const v of this.vivos.values()) v.ctl.abort()
  }

  private cancion(id: string): Cancion {
    const c = this.deps.biblioteca.obtener(id)
    if (!c) throw new ErrorVoz('ARGUMENTOS_NO_VALIDOS', 'La canción no existe o está dañada.')
    return c
  }

  private lanzar(
    tarea: Tarea,
    cancionId: string,
    extra: Record<string, unknown>,
    señal?: AbortSignal
  ): Promise<Record<string, unknown>> {
    if (!this.disponible(tarea))
      return Promise.reject(new ErrorVoz('MODELO_NO_DISPONIBLE', 'FUNCION_NO_INSTALADA'))
    if (this.vivos.has(cancionId))
      return Promise.reject(new ErrorVoz('EN_CURSO', 'Ya se está escuchando esta canción.'))
    const cancion = this.cancion(cancionId)
    const pista = this.deps.biblioteca.rutaVozSeparada(cancionId)
    if (!pista || esInstrumental(cancion))
      return Promise.reject(new ErrorVoz('ENTRADA_INCOMPLETA', 'La canción no tiene voz separada.'))
    const entrada = join(this.deps.dirBiblioteca, cancionId, pista)
    const ctl = new AbortController()
    const alAbortar = (): void => ctl.abort()
    if (señal?.aborted) ctl.abort()
    señal?.addEventListener('abort', alAbortar, { once: true })
    this.vivos.set(cancionId, { ctl, tarea })
    const emitir = (fase: ProgresoVozIpc['fase'], valor: number | null): void =>
      this.deps.emitir?.({ cancionId, tarea, fase, valor })
    const correr = async (): Promise<Record<string, unknown>> => {
      const comprobar = (): void => {
        if (ctl.signal.aborted) throw new ErrorVoz('CANCELADO', 'Cancelado.')
      }
      comprobar()
      emitir('en_espera', null)
      await this.deps.esperarHueco?.(ctl.signal)
      comprobar()
      const perfil = this.deps.config.obtener().instalacion.perfil_hardware
      const pedir = (dispositivo: 'cpu' | 'cuda'): Promise<Record<string, unknown>> =>
        this.deps.ejecutar(
          COMANDO[tarea],
          { entrada, modelo_dir: join(this.deps.dirModelos, tarea), dispositivo, ...extra },
          {
            señal: ctl.signal,
            alProgreso: (p) =>
              emitir(p.fase === 'escuchando' ? 'escuchando' : 'preparando', p.valor ?? null)
          }
        )
      try {
        return await pedir(perfil === 'cuda' ? 'cuda' : 'cpu')
      } catch (e) {
        if (perfil !== 'cuda' || (e as { codigo?: string }).codigo !== 'MEMORIA_INSUFICIENTE')
          throw e
        this.deps.registrar?.(
          'aviso',
          `${tarea} ${cancionId}: sin memoria gráfica, con el procesador`
        )
        comprobar()
        return pedir('cpu')
      }
    }
    const p = this.cola.then(correr, correr).finally(() => {
      señal?.removeEventListener('abort', alAbortar)
      this.vivos.delete(cancionId)
      emitir('fin', null)
    })
    // Sin la letra ni rutas: el código y el mensaje del worker bastan para entender un informe.
    this.cola = p.catch((e: unknown) => {
      const { codigo = 'ERROR_INTERNO', mensaje = '' } = (e ?? {}) as {
        codigo?: string
        mensaje?: string
      }
      if (codigo !== 'CANCELADO')
        this.deps.registrar?.('error', `${tarea} ${cancionId}: ${codigo} ${mensaje}`)
    })
    return p
  }
}
