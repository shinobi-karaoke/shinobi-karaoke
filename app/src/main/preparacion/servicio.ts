import type { LineaAlineada, ResultadoTranscribir } from '../../shared/sincronia'
import {
  contarLineas,
  type Cancion,
  type Config,
  type EstadoPicos,
  type PasoPreparacion,
  type Preparacion
} from '../../shared'
import { esInstrumental } from '../../shared/cancion'
import { aplicaPreparar } from '../../shared/derivados'
import { ESPERA_LEGADA } from '../../shared/espera'
import { evaluarEncajeConPicos } from '../../shared/encaje'
import {
  encajaAlineada,
  encajeAlineado,
  inventadas,
  palabrasDe,
  parecidoConLoOido,
  PARECIDO_MINIMO,
  partirVersosLargos,
  puntosAlineada
} from '../../shared/eleccionVoz'
import type { CambioPreparacionIpc } from '../../shared/ipc'
import type { ElementoLetra, Letra } from '../../shared/letra'
import { detectarVoz } from '../../shared/silencios'
import { proponerAjusteSilenciosSinSolapes } from '../../shared/solapes'
import type { ResultadoBusquedaLetra } from '../../shared/letrasBusqueda'
import type { EventoCancion, CambioCancion } from '../biblioteca/operaciones'
import type { BusquedaGuardada } from '../letras/busqueda'
import type { ResultadoComprobacionGuardada } from '../letras/comprobacion'
import { ErrorLrclib } from '../letras/lrclib'
import type { NivelBase } from '../picos/formato'
import {
  agruparPorTexto,
  elegirDelGrupo,
  elegirLetra,
  NO_ELIGE_GUARDADO,
  type CandidatoEvaluado,
  type DecisionEleccion
} from './eleccion'

const MODULO = 'preparacion'

/** Reintentos de una búsqueda sin red o con el servicio caído (spec 04, F5-P5: una vez a los 60 s). */
export const REINTENTOS_BUSQUEDA_MS: readonly number[] = [60_000]
/** Cada cuánto se mira si los picos o el desbloqueo de la edición están listos. */
export const SONDEO_MS = 500
/** Tope de espera a que se generen los picos de la voz (4 min de audio tardan segundos). */
export const ESPERA_PICOS_MAXIMA_MS = 5 * 60_000
/** Letras distintas que se alinean, como mucho, para elegir: cada una vuelve a escuchar la canción. */
export const MAX_LETRAS_ALINEADAS = 4

/** Motivos por los que `preparar` omite una canción (ADR 0025 §7). */
export type MotivoOmitida =
  | 'YA_LISTA'
  | 'EN_CURSO'
  | 'SIN_FUENTE'
  | 'EDICION_BLOQUEADA'
  | 'NADA_QUE_HACER'
  /** «Ajustar los fines…» sin `pistas/voz.flac` (pregunta 0315). */
  | 'SIN_VOZ'
  /** «Ajustar los fines…»: los picos de la voz no se pudieron generar o tardaron demasiado (pregunta 0315). */
  | 'SIN_PICOS'

/** Por qué no se consiguió el nivel de los picos de la voz. */
export type FalloPicos = 'no_disponible' | 'error' | 'limite'

/**
 * Pide los picos de la voz y espera a que estén listos, con el sondeo de siempre y el límite
 * `ESPERA_PICOS_MAXIMA_MS`. La usan la corrida de un borrador y «Ajustar los fines…» de una Lista. Con `vivo`
 * se comprueba que la corrida sigue en pie en cada vuelta (lanza si no).
 */
export async function esperarPicos(
  deps: {
    picos: DependenciasPreparacion['picos']
    ahora: () => Date
    esperar: (ms: number, señal: AbortSignal) => Promise<void>
    sondeoMs: number
  },
  id: string,
  señal: AbortSignal,
  vivo: () => void = () => undefined
): Promise<{ nivel: NivelBase | null; fallo: FalloPicos | null }> {
  const limite = deps.ahora().getTime() + ESPERA_PICOS_MAXIMA_MS
  for (let sinDisponible = 0; ;) {
    const e = await deps.picos.solicitar(id)
    vivo()
    if (e.estado === 'lista') return { nivel: await deps.picos.nivelBase(id), fallo: null }
    if (e.estado === 'error') return { nivel: null, fallo: 'error' }
    if (e.estado === 'no_disponible' && ++sinDisponible > 5) {
      return { nivel: null, fallo: 'no_disponible' }
    }
    if (deps.ahora().getTime() > limite) return { nivel: null, fallo: 'limite' }
    await deps.esperar(deps.sondeoMs, señal)
    vivo()
  }
}

export interface PlanPreparacion {
  id: string
  aplica: boolean
  /** Pasos que haría, con los nombres de `PASOS_PREPARACION` salvo la espera de la separación. */
  pasos: PasoPreparacion[]
  /** Letra sin `intacta`: solo se aplica con confirmación (`preparar(ids, { finesSinMarca: true })`). */
  confirmar?: 'finesSinMarca'
  motivo?: MotivoOmitida
}

export interface PuertoBibliotecaPreparacion {
  obtener(id: string): Cancion | null
  listar(): { id: string; preparacion?: { estado: string } | null }[]
  actualizar(id: string, cambio: CambioCancion): Promise<unknown>
  suscribir(cb: (evento: EventoCancion) => void): () => void
}

export interface DependenciasPreparacion {
  biblioteca: PuertoBibliotecaPreparacion
  busqueda: {
    buscarParaPreparacion(
      cancionId: string,
      opciones?: { explicita?: boolean }
    ): Promise<{ resultado: ResultadoBusquedaLetra | null; busqueda: BusquedaGuardada }>
    cancelarAutomaticas(cancionId?: string): void
  }
  letras: {
    guardar(
      peticion: {
        cancionId: string
        origen: 'lrclib' | 'manual' | 'archivo'
        lrclib_id: number | null
        lineas: ResultadoBusquedaLetra['candidatos'][number]['lineas']
        desfase_ms?: number
      },
      opciones: {
        porPreparacion: true
        /** Marca como coro las líneas enteras entre paréntesis (ADR 0051). */
        coros?: boolean
        datosLrclib?: { titulo: string; artista: string; album: string | null }
      }
    ): Promise<unknown>
    /** `null`: el editor tiene abierta la canción y no se escribió (0394: se aplazan los fines). */
    aplicarFinesPreparacion(
      cancionId: string,
      fines: ReadonlyMap<string, number>
    ): Promise<number | null>
    /** Tiempos escuchados con la voz (ADR 0047); `null`: el editor tiene abierta la canción. */
    aplicarSincronia?(
      cancionId: string,
      alineadas: readonly LineaAlineada[],
      dudosas?: ReadonlySet<string>,
      /** Sustituyen a las guardadas: los versos largos, ya partidos. */
      lineas?: readonly ElementoLetra[]
    ): Promise<{ lineas: number } | null>
    /** Aviso de que el editor soltó la canción (0394). Devuelve la baja. */
    alLiberarEdicion?(cb: (cancionId: string) => void): () => void
    /** El editor tiene abierta la letra de esa canción (no se escribe: su copia en memoria la revertiría). */
    enEdicion?(cancionId: string): boolean
  }
  picos: {
    solicitar(cancionId: string): Promise<EstadoPicos>
    nivelBase(cancionId: string): Promise<NivelBase | null>
  }
  /** `comprobarLetraGuardada` de la tarea 0367, ya con sus dependencias (no se duplica). */
  comprobar(cancionId: string): Promise<ResultadoComprobacionGuardada | null>
  /** `contarDudosasGuardadas` (tarea 0334): `null` sin letra. */
  contarDudosas(cancion: Cancion): Promise<{ dudosas: number; importantes: number } | null>
  config: { obtener(): Pick<Config, 'preparacion'> }
  /**
   * Separación de la canción (pregunta 0223 §4): `hayTrabajo` dice si el gestor tiene un trabajo `separar`
   * en cola o en curso; `encolar` la pide por el camino de siempre (`alCompletarFuente`).
   */
  separacion?: {
    hayTrabajo(cancionId: string): boolean
    encolar(cancionId: string): Promise<void>
    /** `false`: la función «Separar la voz» no está instalada y no hay voz que esperar (ADR 0047). */
    disponible?(): boolean
  }
  /** Con la letra recién sincronizada: nota de calidad y voz sin letra (ADR 0049). No falla. */
  valorar?(
    cancionId: string,
    señal: AbortSignal,
    /** `escuchada`: el resultado de `voz.sincronizar` que se usó, entre los de todas las letras probadas. */
    sincronia: {
      escuchada: readonly LineaAlineada[]
      aplicada: readonly LineaAlineada[]
      antes: Letra
    }
  ): Promise<void>
  /** Funciones que escuchan la voz (ADR 0047). `disponible`: instaladas y la canción lo admite. */
  voz?: {
    disponible(tarea: 'sincronizar' | 'transcribir', cancion: Cancion): boolean
    transcribir(cancionId: string, señal: AbortSignal): Promise<ResultadoTranscribir>
    sincronizar(
      cancionId: string,
      lineas: { id: string; texto: string }[],
      señal: AbortSignal
    ): Promise<LineaAlineada[]>
  }
  /** Una canción ha dejado de necesitar la voz: las separaciones que esperaban pueden seguir. */
  alSoltarVoz?(): void
  /** Pausa de toda la cola (usuario o parada automática): no se empieza ninguna búsqueda mientras dure. */
  retenida?(): boolean
  /** Hay una sesión en vivo (ADR 0017 §9): no se escribe en la canción hasta que acabe. */
  edicionBloqueada(): boolean
  emitir?(cambio: CambioPreparacionIpc): void
  ahora?(): Date
  /** Espera abortable; sustituible por un reloj falso. */
  esperar?(ms: number, señal: AbortSignal): Promise<void>
  reintentosBusquedaMs?: readonly number[]
  sondeoMs?: number
  registrar?(nivel: 'info' | 'aviso' | 'error', mensaje: string): void
}

export type OrigenPreparacion = Preparacion['origen']

/** Inicio y fin de cada corrida (lo usan la tanda y el diario de pendientes, tarea 0309). */
export type EventoCorrida =
  | { tipo: 'inicio'; id: string; origen: OrigenPreparacion; finesSinMarca?: boolean }
  | { tipo: 'fin'; id: string; preparacion: Preparacion | null }

type ResultadoBusquedaPreparacion = Awaited<
  ReturnType<DependenciasPreparacion['busqueda']['buscarParaPreparacion']>
>

type MotivoParada = 'cancelar' | 'usuario' | 'cierre' | 'eliminar' | 'interruptor'

/** Se lanza dentro de una corrida cuando se detiene; se captura en `ejecutar`. */
class Detenida extends Error {
  constructor(readonly motivo: MotivoParada) {
    super(`Preparación detenida: ${motivo}`)
  }
}

interface Corrida {
  id: string
  origen: OrigenPreparacion
  /** El usuario confirmó poner fines a una letra sin `intacta` (ADR 0025, revisión 0278). */
  finesSinMarca: boolean
  /** La canción no tenía registro de preparación al empezar: si se detiene sin hacer nada, se retira. */
  sinRegistroPrevio: boolean
  ctl: AbortController
  /** Tiempos y texto de la letra en el último momento conocido (para ver si la toca el usuario). */
  firma: string | null
  /** La letra la puso la app en esta corrida: sus versos se pueden partir. */
  propia: boolean
  /** La letra la escribió la app desde la voz: líneas que conviene escuchar. */
  dudosas: Set<string>
  /** La corrida está escribiendo la letra: lo que cambie no es del usuario. */
  escribiendo: boolean
  /** Le toca escuchar la voz en cuanto esté separada (o ya lo hace): la separación siguiente espera. */
  conVoz: boolean
  /** Lo que se oye en la canción, si ya se escuchó: no se repite. */
  oido: ResultadoTranscribir | null
  /** Última alineación, con los textos que la dieron: si se guarda esa letra, no se repite. */
  alineada: { textos: string; lineas: LineaAlineada[] } | null
  fin: Promise<void>
}

/** Líneas del borrador, con los tiempos aproximados que caben: crecientes y sin pisarse. */
export function lineasTranscritas(
  r: ResultadoTranscribir
): ResultadoBusquedaLetra['candidatos'][number]['lineas'] {
  let previo = -1
  return r.lineas.map((l, i) => {
    const inicio = Math.max(l.inicio_ms, previo + 1)
    previo = inicio
    const tope = r.lineas[i + 1]?.inicio_ms ?? Infinity
    const fin = Math.min(l.fin_ms, tope)
    return {
      id: `t${String(i + 1)}`,
      tipo: 'linea' as const,
      texto: l.texto,
      inicio_ms: inicio,
      fin_ms: fin > inicio ? fin : null,
      palabras: null
    }
  })
}

const palabrasDeCandidato = (e: CandidatoEvaluado): string[] =>
  e.candidato.lineas.flatMap((l) => (l.tipo === 'linea' ? palabrasDe(l.texto) : []))

/** Tiempos y texto de las líneas (sin `offset_ms`: una corrección del desfase no es una edición). */
const firmaDeLetra = (c: Cancion | null): string | null =>
  c?.letra
    ? JSON.stringify(c.letra.lineas.map((l) => [l.id, l.inicio_ms, l.fin_ms, l.texto]))
    : null

const esperaReal = (ms: number, señal: AbortSignal): Promise<void> =>
  new Promise((resolver) => {
    if (señal.aborted) return resolver()
    const t = setTimeout(fin, ms)
    function fin(): void {
      clearTimeout(t)
      señal.removeEventListener('abort', fin)
      resolver()
    }
    señal.addEventListener('abort', fin, { once: true })
  })

/**
 * Preparación desatendida (ADR 0025 §2): lleva una canción sola hasta «Lista para revisar». Una corrida
 * por canción, con pasos idempotentes que miran el estado real cada vez (nunca sustituye una letra, no
 * toca tiempos editados). Solo este servicio escribe `cancion.preparacion`, siempre a través de
 * `ServicioBiblioteca`; la letra y los fines los escribe `ServicioLetras`. Nunca marca una canción Lista.
 *
 * La tanda, la pausa, las paradas y reanudar al abrir son de la tarea 0309: se apoyan en `iniciar`,
 * `cancelar`, `enCurso` y en el evento `emitir`.
 */
export class ServicioPreparacion {
  private readonly corridas = new Map<string, Corrida>()
  /** Candidatos de la búsqueda en curso (con texto): solo en memoria, nunca a disco (ADR 0025 §1). */
  private readonly resultados = new Map<string, ResultadoBusquedaLetra>()
  private readonly oyentesCorrida = new Set<(e: EventoCorrida) => void>()
  private readonly firmasDudosas = new Map<string, string>()
  private readonly recuentos = new Map<string, Promise<void>>()
  private readonly baja: () => void
  private readonly bajaEdicion: (() => void) | undefined
  /** Canciones cuyos fines esperan a que el editor se cierre (0394). Solo en memoria. */
  private readonly finesAplazados = new Set<string>()
  private readonly ahora: () => Date
  private readonly esperar: (ms: number, señal: AbortSignal) => Promise<void>
  private readonly sondeoMs: number
  private readonly reintentosMs: readonly number[]

  constructor(private readonly deps: DependenciasPreparacion) {
    this.ahora = deps.ahora ?? (() => new Date())
    this.esperar = deps.esperar ?? esperaReal
    this.sondeoMs = deps.sondeoMs ?? SONDEO_MS
    this.reintentosMs = deps.reintentosBusquedaMs ?? REINTENTOS_BUSQUEDA_MS
    this.baja = deps.biblioteca.suscribir((e) => this.alCambiarCancion(e))
    this.bajaEdicion = deps.letras.alLiberarEdicion?.((id) => this.alLiberarEdicion(id))
  }

  // --- Consultas ---------------------------------------------------------------------------------

  enCurso(cancionId: string): boolean {
    return this.corridas.has(cancionId)
  }

  /**
   * ¿La canción forma parte de una tanda de varias? Hasta que exista la tanda (tarea 0309): hay otra
   * preparación en marcha. Con ello `comprobarLetraGuardada` no emite el toast por canción (spec 04, F5-P8).
   */
  enTandaDeVarias(cancionId: string): boolean {
    return this.corridas.has(cancionId) && this.corridas.size >= 2
  }

  /** Qué haría `preparar` con cada canción, sin ejecutar nada (`preparacion.previsualizar`). */
  previsualizar(ids: readonly string[]): PlanPreparacion[] {
    return ids.map((id) => this.plan(id))
  }

  private plan(id: string): PlanPreparacion {
    const omitida = (motivo: MotivoOmitida): PlanPreparacion => ({
      id,
      aplica: false,
      pasos: [],
      motivo
    })
    const cancion = this.deps.biblioteca.obtener(id)
    if (!cancion) return omitida('NADA_QUE_HACER')
    if (this.corridas.has(id)) return omitida('EN_CURSO')
    const regla = aplicaPreparar(cancion)
    if (regla.motivo === 'YA_LISTA' && cancion.estado === 'lista') return omitida('YA_LISTA')
    if (regla.motivo === 'SIN_FUENTE') return omitida('SIN_FUENTE')
    if (this.deps.edicionBloqueada()) return omitida('EDICION_BLOQUEADA')
    if (!regla.aplica) return omitida(regla.motivo ?? 'NADA_QUE_HACER')
    // Una Lista no espera: con el editor abierto sobre ella se omite al momento.
    if (cancion.estado === 'lista' && this.deps.letras.enEdicion?.(id)) {
      return omitida('EDICION_BLOQUEADA')
    }
    return {
      id,
      aplica: true,
      pasos: regla.pasos,
      ...(regla.confirmar ? { confirmar: regla.confirmar } : {})
    }
  }

  // --- Entradas ----------------------------------------------------------------------------------

  /**
   * Una canción acaba de completar su fuente (archivo importado o descarga de YouTube): con el interruptor
   * «Buscar la letra automáticamente» activo y sin registro previo, empieza sola. Apagado, no hace nada
   * (ni se pide nada a LRCLIB: privacidad, ADR 0005 revisado).
   */
  alFuenteLista(cancionId: string): void {
    const cancion = this.deps.biblioteca.obtener(cancionId)
    const eleccion = cancion?.fuente.eleccion
    // Lo elegido al añadirla manda sobre el interruptor; si el usuario va a pegar la letra, no hay prisa.
    if (eleccion?.letra === 'pegar') return
    if (!eleccion && !this.deps.config.obtener().preparacion.automatica) return
    if (!cancion || cancion.estado !== 'borrador' || cancion.preparacion) return
    this.iniciar(cancionId, 'automatica')
  }

  /**
   * `preparacion.preparar`: lanza la preparación desde el primer paso pendiente de cada canción. Cuenta
   * como acción del usuario aunque el interruptor esté apagado. Nunca sustituye una letra existente.
   */
  async preparar(
    ids: readonly string[],
    opciones: { finesSinMarca?: boolean } = {}
  ): Promise<{
    aceptadas: string[]
    omitidas: { id: string; motivo: MotivoOmitida }[]
    /** Fines puestos por canción en las Listas (su camino «solo fines» termina aquí; sin registro). */
    fines?: Record<string, number>
  }> {
    const aceptadas: string[] = []
    const omitidas: { id: string; motivo: MotivoOmitida }[] = []
    const fines: Record<string, number> = {}
    for (const id of new Set(ids)) {
      const plan = this.plan(id)
      // Sin la confirmación, una letra sin `intacta` sigue como si no hubiera nada que hacer.
      const sinConfirmar = plan.confirmar !== undefined && opciones.finesSinMarca !== true
      if (sinConfirmar) omitidas.push({ id, motivo: 'NADA_QUE_HACER' })
      else if (plan.aplica && this.deps.biblioteca.obtener(id)?.estado === 'lista') {
        const r = await this.soloFinesLista(id)
        if ('motivo' in r) omitidas.push({ id, motivo: r.motivo })
        else {
          aceptadas.push(id)
          fines[id] = r.puestos
        }
      } else if (
        plan.aplica &&
        this.iniciar(id, 'manual', { finesSinMarca: plan.confirmar !== undefined })
      ) {
        aceptadas.push(id)
      } else omitidas.push({ id, motivo: plan.motivo ?? 'EN_CURSO' })
    }
    return { aceptadas, omitidas, ...(Object.keys(fines).length > 0 ? { fines } : {}) }
  }

  /** Listas que reciben fines ahora mismo (para `enReposo`). */
  private readonly listas = new Set<Promise<unknown>>()

  /**
   * «Ajustar los fines…» sobre una Lista o Letra lista (preguntas 0296 y 0315): solo los fines de la variante
   * prudente, sin registro `preparacion`, sin cambiar el estado, sin buscar ni separar y sin red. Sin la caché
   * de picos de la voz (las canciones del MVP y de 0.2.1 no la tienen hasta abrir su editor) la genera y
   * espera: es un dato derivado, `cancion.json` y la letra no cambian por ello. Sin pista de voz, `SIN_VOZ`;
   * si los picos fallan o tardan más del límite, `SIN_PICOS`. Nunca toca inicios, fines fijados, palabras ni
   * `offset_ms`.
   */
  private async soloFinesLista(
    id: string
  ): Promise<{ puestos: number } | { motivo: MotivoOmitida }> {
    const trabajo = (async (): Promise<{ puestos: number } | { motivo: MotivoOmitida }> => {
      let nivel = await this.deps.picos.nivelBase(id)
      if (!nivel) {
        const espera = await esperarPicos(
          this.dependenciasPicos(),
          id,
          new AbortController().signal
        ).catch(() => ({ nivel: null, fallo: 'error' as const }))
        if (espera.fallo === 'no_disponible') return { motivo: 'SIN_VOZ' }
        nivel = espera.nivel
        if (!nivel) return { motivo: 'SIN_PICOS' }
      }
      const letra = this.deps.biblioteca.obtener(id)?.letra
      if (!letra) return { motivo: 'NADA_QUE_HACER' }
      const propuesta = proponerAjusteSilenciosSinSolapes(
        letra,
        detectarVoz({ pasoMs: nivel.pasoMs, pares: nivel.pares }),
        {
          duracionMs: nivel.duracionMs,
          espera: ESPERA_LEGADA,
          soloFinesAutomaticos: true,
          activarComodin: false,
          origenFin: 'preparacion'
        }
      )
      const fines = new Map(propuesta.cambios.map((x) => [x.id, x.finDespues]))
      const puestos = await this.deps.letras.aplicarFinesPreparacion(id, fines)
      return puestos === null ? { motivo: 'EDICION_BLOQUEADA' } : { puestos }
    })()
    this.listas.add(trabajo)
    try {
      return await trabajo
    } finally {
      this.listas.delete(trabajo)
    }
  }

  /** Arranca la corrida de una canción. `false` si ya hay una. */
  iniciar(
    cancionId: string,
    origen: OrigenPreparacion,
    { finesSinMarca = false }: { finesSinMarca?: boolean } = {}
  ): boolean {
    if (this.corridas.has(cancionId)) return false
    const previa = this.deps.biblioteca.obtener(cancionId)
    const c: Corrida = {
      id: cancionId,
      origen,
      finesSinMarca,
      sinRegistroPrevio: !previa?.preparacion,
      ctl: new AbortController(),
      firma: firmaDeLetra(previa),
      dudosas: new Set(),
      escribiendo: false,
      propia: false,
      conVoz: false,
      oido: null,
      alineada: null,
      fin: Promise.resolve()
    }
    this.corridas.set(cancionId, c)
    this.avisarCorrida({ tipo: 'inicio', id: cancionId, origen, finesSinMarca })
    c.fin = this.ejecutar(c).finally(() => {
      this.soltarVoz(c)
      this.corridas.delete(cancionId)
      this.resultados.delete(cancionId)
      this.avisarCorrida({
        tipo: 'fin',
        id: cancionId,
        preparacion: this.deps.biblioteca.obtener(cancionId)?.preparacion ?? null
      })
    })
    return true
  }

  /** Inicio y fin de cada corrida. Devuelve la función para darse de baja. */
  suscribirCorridas(cb: (e: EventoCorrida) => void): () => void {
    this.oyentesCorrida.add(cb)
    return () => this.oyentesCorrida.delete(cb)
  }

  private avisarCorrida(e: EventoCorrida): void {
    for (const cb of this.oyentesCorrida) {
      try {
        cb(e)
      } catch (err) {
        this.deps.registrar?.('error', `${MODULO}: oyente de corridas falló: ${String(err)}`)
      }
    }
  }

  /**
   * Alguna canción ya separada está a punto de escuchar su voz o escuchándola: la siguiente separación espera,
   * para que cada canción se termine en cuanto se separa y no al final del lote (ADR 0051).
   */
  ocupaVoz(): boolean {
    return [...this.corridas.values()].some(
      (c) =>
        c.conVoz &&
        this.deps.biblioteca.obtener(c.id)?.pasos.separacion.estado === 'completado' &&
        (this.puedeOir(c.id, 'sincronizar') || this.puedeOir(c.id, 'transcribir'))
    )
  }

  private soltarVoz(c: Corrida): void {
    if (!c.conVoz) return
    c.conVoz = false
    this.deps.alSoltarVoz?.()
  }

  /** Canciones con una corrida en marcha. */
  ids(): string[] {
    return [...this.corridas.keys()]
  }

  /** `preparacion.cancelar`: detiene la de una canción (deja `detenida` o retira el registro si no hizo nada). */
  async cancelar(cancionId: string): Promise<void> {
    await this.detener(cancionId, 'cancelar')
  }

  /** La canción se va a eliminar: se detiene sin escribir nada más en ella. */
  async alEliminar(cancionId: string): Promise<void> {
    await this.detener(cancionId, 'eliminar')
    this.firmasDudosas.delete(cancionId)
  }

  /**
   * Cerrar la app (o la ventana en macOS): lo que esté en curso pasa a `detenida` con su paso y
   * `error.codigo = "CIERRE"`. Debe ir **antes** de cancelar los trabajos, para que la separación
   * interrumpida no se tome por una cancelación del usuario.
   */
  async detenerPorCierre(): Promise<void> {
    await Promise.all([...this.corridas.keys()].map((id) => this.detener(id, 'cierre')))
  }

  /** Salida definitiva de la app: se deja de escuchar la biblioteca y se detiene todo. */
  async cerrar(): Promise<void> {
    this.baja()
    this.bajaEdicion?.()
    await this.detenerPorCierre()
  }

  /**
   * Arranque: un registro `en_curso` sin corrida es de una sesión que no pudo cerrarse bien (caída):
   * pasa a `detenida` por cierre para que no se quede «Preparando» para siempre (la reanudación es de 0309).
   */
  async normalizarAlArrancar(): Promise<void> {
    for (const r of this.deps.biblioteca.listar()) {
      if (r.preparacion?.estado !== 'en_curso' || this.corridas.has(r.id)) continue
      const p = this.deps.biblioteca.obtener(r.id)?.preparacion
      if (!p) continue
      await this.escribirRegistro(r.id, {
        ...p,
        estado: 'detenida',
        error: { codigo: 'CIERRE', mensaje: '' },
        actualizado: this.ahora().toISOString()
      }).catch(() => undefined)
    }
  }

  private async detener(cancionId: string, motivo: MotivoParada): Promise<void> {
    const c = this.corridas.get(cancionId)
    if (!c) return
    c.ctl.abort(new Detenida(motivo))
    this.deps.busqueda.cancelarAutomaticas(cancionId)
    await c.fin
  }

  // --- La corrida --------------------------------------------------------------------------------

  private async ejecutar(c: Corrida): Promise<void> {
    try {
      await this.cadena(c)
    } catch (e) {
      await this.alAcabarMal(c, e)
    }
  }

  private async cadena(c: Corrida): Promise<void> {
    const { id } = c
    await this.fijar(c, { estado: 'en_curso', error: null })
    const letra = await this.pasoBuscar(c)
    if (letra === 'fin') return
    c.conVoz = true
    const nivel = await this.pasoEsperar(c)
    if (nivel === 'fin') return
    if (letra === 'transcribir') {
      if (!(await this.pasoTranscribir(c))) return
    } else if (!(await this.pasoComprobar(c, nivel))) return
    const sincronizada = await this.pasoSincronizar(c)
    this.soltarVoz(c)
    if (!sincronizada) await this.pasoFines(c, nivel)
    const cancion = this.deps.biblioteca.obtener(id)
    if (!cancion) throw new Detenida('eliminar')
    const { dudosas, importantes } = (await this.deps.contarDudosas(cancion)) ?? {
      dudosas: 0,
      importantes: 0
    }
    this.vivo(c)
    await this.fijar(c, {
      estado: 'lista_para_revisar',
      paso: null,
      dudosas,
      dudosas_importantes: importantes
    })
    this.deps.registrar?.('info', `${MODULO} ${id}: lista para revisar (dudosas=${dudosas})`)
  }

  /**
   * Buscar la letra. `fin` si la corrida termina aquí (sin letra, instrumental, error); `transcribir` si
   * hay que escribirla desde la voz, porque se eligió así o porque no apareció (ADR 0047 §5).
   */
  private async pasoBuscar(c: Corrida): Promise<'letra' | 'transcribir' | 'fin'> {
    const { id } = c
    // Ya tiene letra (la eligió el usuario antes o durante): no se busca, solo se comprueba.
    if (contarLineas(this.deps.biblioteca.obtener(id)?.letra) > 0) return 'letra'
    const eleccion = this.deps.biblioteca.obtener(id)?.fuente.eleccion
    if (eleccion?.letra === 'transcribir' && this.puedeOir(id, 'transcribir')) return 'transcribir'
    for (let intento = 0; ; intento++) {
      await this.fijar(c, { paso: 'buscando_letra', error: null })
      const r = await this.buscar(c)
      this.vivo(c)
      if (r.resultado) this.resultados.set(id, r.resultado)
      await this.fijar(c, { busqueda: r.busqueda })
      const { resultado, motivo } = r.busqueda
      if (resultado === 'elige') return 'letra'
      if (
        resultado === 'sin_letra' &&
        eleccion?.transcribir_si_falta &&
        this.puedeOir(id, 'transcribir')
      ) {
        return 'transcribir'
      }
      if (resultado === 'sin_letra' || resultado === 'instrumental') {
        await this.fijar(c, { estado: 'sin_letra', paso: null })
        return 'fin'
      }
      // `pendiente`: sin red o servicio caído.
      const espera = this.reintentosMs[intento]
      if (espera === undefined) {
        await this.fijar(c, {
          estado: 'error',
          paso: null,
          error: { codigo: motivo ?? 'SIN_CONEXION', mensaje: '' }
        })
        return 'fin'
      }
      await this.esperar(espera, c.ctl.signal)
      this.vivo(c)
    }
  }

  private async buscar(c: Corrida): Promise<ResultadoBusquedaPreparacion> {
    // En pausa no sale ninguna petición; cancelada justo antes de pedirla, tampoco.
    while (this.deps.retenida?.()) {
      await this.esperar(this.sondeoMs, c.ctl.signal)
      this.vivo(c)
    }
    this.vivo(c)
    try {
      return await this.deps.busqueda.buscarParaPreparacion(c.id, {
        explicita:
          c.origen === 'manual' ||
          this.deps.biblioteca.obtener(c.id)?.fuente.eleccion?.letra === 'buscar'
      })
    } catch (e) {
      this.vivo(c)
      // El interruptor se apagó con la petición aún en la cola: no salió nada.
      if (e instanceof ErrorLrclib && e.codigo === 'CANCELADO') throw new Detenida('interruptor')
      throw e
    }
  }

  /**
   * Espera la separación y los picos. `'fin'` si la corrida termina (separación en error con candidatas:
   * `elige_letra` sin encaje); `null` si no hay picos (sin encaje y sin fines).
   */
  private async pasoEsperar(c: Corrida): Promise<NivelBase | null | 'fin'> {
    const { id } = c
    // Una canción instrumental no tiene voz con la que comprobar nada (ADR 0035).
    const cancionInicial = this.deps.biblioteca.obtener(id)
    if (cancionInicial && esInstrumental(cancionInicial)) return null
    if (
      cancionInicial?.pasos.separacion.estado === 'pendiente' &&
      this.deps.separacion?.disponible?.() === false
    ) {
      return null
    }
    await this.fijar(c, { paso: 'esperando_separacion' })
    // Fuente lista y separación pendiente que nadie lanzó (p. ej. «Preparar» sobre un borrador): se encola.
    const actual = this.deps.biblioteca.obtener(id)
    if (
      actual?.pasos.fuente.estado === 'completado' &&
      actual.pasos.separacion.estado === 'pendiente' &&
      this.deps.separacion &&
      !this.deps.separacion.hayTrabajo(id)
    ) {
      await this.deps.separacion.encolar(id)
      this.vivo(c)
    }
    // «Lanzada»: la separación ya tiene su trabajo (en cola o en curso). Si deja de tenerlo sin haber
    // terminado, alguien la canceló, aunque la corrida no llegara a verla `en_curso` (pregunta 0240).
    const lanzada = this.deps.separacion?.hayTrabajo(id) ?? false
    let vistaEnCurso = false
    const separacion = await this.esperarCancion(c, (cancion) => {
      const e = cancion.pasos.separacion.estado
      if (e === 'completado') return 'ok'
      if (e === 'error') return 'error'
      if (e === 'en_curso') vistaEnCurso = true
      // Cancelada desde la tarjeta (vuelve a `pendiente`) o interrumpida: la cadena se detiene. Tras un cierre,
      // la que se retoma sigue `interrumpido` hasta que le llega el turno.
      if (e === 'interrumpido') return this.deps.separacion?.hayTrabajo(id) ? undefined : 'parada'
      if (
        e === 'pendiente' &&
        (vistaEnCurso || (lanzada && !this.deps.separacion?.hayTrabajo(id)))
      ) {
        return 'parada'
      }
      return undefined
    })
    if (separacion === 'parada') throw new Detenida('cancelar')
    if (separacion === 'error') {
      // Sin voz no hay encaje: con candidatas, el usuario elige; con letra, se queda como está.
      if (contarLineas(this.deps.biblioteca.obtener(id)?.letra) === 0) {
        const busqueda = this.deps.biblioteca.obtener(id)?.preparacion?.busqueda
        await this.fijar(c, {
          estado: 'elige_letra',
          paso: null,
          ...(busqueda ? { busqueda: { ...busqueda, no_elige: 'sinComprobar' as const } } : {})
        })
        return 'fin'
      }
      return null
    }
    return this.esperarPicos(c)
  }

  private async esperarPicos(c: Corrida): Promise<NivelBase | null> {
    const r = await esperarPicos(this.dependenciasPicos(), c.id, c.ctl.signal, () => this.vivo(c))
    return r.nivel
  }

  private dependenciasPicos() {
    return {
      picos: this.deps.picos,
      ahora: this.ahora,
      esperar: this.esperar,
      sondeoMs: this.sondeoMs
    }
  }

  /** Comprobar la letra con la voz y elegir. `false` si la corrida termina (`elige_letra`). */
  private async pasoComprobar(c: Corrida, nivel: NivelBase | null): Promise<boolean> {
    const { id } = c
    await this.fijar(c, { paso: 'comprobando' })
    if (contarLineas(this.deps.biblioteca.obtener(id)?.letra) === 0) {
      const resultado = this.resultados.get(id)
      const evaluados: CandidatoEvaluado[] = (resultado?.candidatos ?? []).map((candidato) => ({
        candidato,
        encaje:
          nivel && candidato.sincronia !== 'texto' ? this.encajeDe(candidato.lineas, nivel) : null
      }))
      const decision = (await this.elegirPorVoz(c, evaluados, nivel)) ?? elegirLetra(evaluados)
      if (decision.tipo === 'no_elige') {
        this.deps.registrar?.('info', `${MODULO} ${id}: elige la letra (${decision.motivo})`)
        const busqueda = this.deps.biblioteca.obtener(id)?.preparacion?.busqueda
        await this.fijar(c, {
          estado: 'elige_letra',
          paso: null,
          ...(busqueda
            ? { busqueda: { ...busqueda, no_elige: NO_ELIGE_GUARDADO[decision.motivo] } }
            : {})
        })
        return false
      }
      // Nunca se sustituye una letra: si el usuario guardó una mientras tanto, solo se comprueba.
      if (contarLineas(this.deps.biblioteca.obtener(id)?.letra) === 0) {
        const { candidato, desfaseMs, sinComprobar } = decision
        await this.escribirLetra(c, async () => {
          await this.deps.letras.guardar(
            {
              cancionId: id,
              origen: candidato.local ? 'archivo' : 'lrclib',
              lrclib_id: candidato.local ? null : candidato.lrclib_id,
              lineas: candidato.lineas,
              ...(desfaseMs === null ? {} : { desfase_ms: desfaseMs })
            },
            {
              porPreparacion: true,
              coros: true,
              ...(candidato.local
                ? {}
                : {
                    datosLrclib: {
                      titulo: candidato.titulo,
                      artista: candidato.artista,
                      album: candidato.album
                    }
                  })
            }
          )
        })
        const previa = this.deps.biblioteca.obtener(id)?.preparacion?.busqueda
        await this.fijar(c, {
          ...(previa ? { busqueda: { ...previa, resultado: 'elegida' as const } } : {}),
          eleccion: {
            por: 'app',
            fecha: this.ahora().toISOString(),
            lrclib_id: candidato.local ? null : candidato.lrclib_id,
            ...(sinComprobar ? { sin_comprobar: true as const } : {}),
            ...(decision.metodo ? { metodo: decision.metodo } : {})
          },
          ...(desfaseMs === null ? {} : { desfase_ms: desfaseMs })
        })
        if (sinComprobar) {
          this.deps.registrar?.(
            'info',
            `${MODULO} ${id}: letra elegida sin comprobar (limitacion=${decision.limitacion ?? 'desconocida'})`
          )
        }
        return true
      }
    }
    // Letra ya guardada: la misma comprobación diferida de la tarea 0367 (corrige solo si está intacta).
    await this.escribirLetra(c, async () => {
      const r = await this.deps.comprobar(id)
      if (r?.corregido == null) return
      const desfase = this.deps.biblioteca.obtener(id)?.letra?.desfase_corregido_ms
      if (desfase !== undefined) await this.fijar(c, { desfase_ms: desfase })
    })
    return true
  }

  /**
   * Elige por lo que se oye (ADR 0051). Con «Escribir la letra», la que más se parece a lo oído; solo con
   * «Sincronizar», la que mejor encaja al alinearla. `null`: decide la regla de los tiempos, como sin esas
   * funciones, porque no se pudo escuchar o porque ya hay una única letra comprobada.
   */
  private async elegirPorVoz(
    c: Corrida,
    evaluados: readonly CandidatoEvaluado[],
    nivel: NivelBase | null
  ): Promise<DecisionEleccion | null> {
    const grupos = agruparPorTexto(evaluados)
    if (grupos.length === 0) return null
    const porTiempos = elegirLetra(evaluados)
    if (grupos.length === 1 && porTiempos.tipo === 'elige' && !porTiempos.sinComprobar) return null
    const propios = this.quiereSincronizar(c.id)
    const anotar = (metodo: string, valor: number): void =>
      this.deps.registrar?.(
        'info',
        `${MODULO} ${c.id}: ${String(grupos.length)} letras distintas; la mejor, ${metodo} ${valor.toFixed(2)}`
      )
    if (this.puedeOir(c.id, 'transcribir')) {
      const oido = await this.oir(c).catch((e: unknown) => {
        this.vivo(c)
        this.avisarSinOir(c, e)
        return null
      })
      if (oido) {
        const palabras = oido.lineas.flatMap((l) => palabrasDe(l.texto))
        const notas = grupos.map((g) => parecidoConLoOido(palabrasDeCandidato(g[0]!), palabras))
        const mejor = Math.max(...notas)
        anotar('parecido', mejor)
        return mejor >= PARECIDO_MINIMO
          ? elegirDelGrupo(grupos[notas.indexOf(mejor)]!, 'oida', propios)
          : { tipo: 'no_elige', motivo: 'no_se_oye' }
      }
    }
    if (!this.puedeOir(c.id, 'sincronizar')) return null
    const voz = nivel ? detectarVoz({ pasoMs: nivel.pasoMs, pares: nivel.pares }).intervalos : []
    let mejor: {
      puntos: number
      grupo: CandidatoEvaluado[]
      alineada: Corrida['alineada']
    } | null = null
    for (const grupo of grupos.slice(0, MAX_LETRAS_ALINEADAS)) {
      const lineas = grupo[0]!.candidato.lineas.filter((l) => l.tipo === 'linea')
      try {
        const r = await this.alinear(c, lineas)
        const encaje = encajeAlineado(r, voz)
        const puntos = puntosAlineada(encaje)
        if (encajaAlineada(encaje) && (!mejor || puntos > mejor.puntos)) {
          mejor = { puntos, grupo, alineada: c.alineada }
        }
      } catch (e) {
        this.vivo(c)
        // Una letra que no cabe en la voz no es la suya; con cualquier otro fallo no se puede juzgar ninguna.
        if ((e as { codigo?: string }).codigo === 'AUDIO_DEMASIADO_CORTO') continue
        this.avisarSinOir(c, e)
        return null
      }
    }
    if (!mejor) return { tipo: 'no_elige', motivo: 'no_encaja' }
    anotar('encaje', mejor.puntos)
    c.alineada = mejor.alineada
    return elegirDelGrupo(mejor.grupo, 'alineada', propios)
  }

  private avisarSinOir(c: Corrida, e: unknown): void {
    const codigo = String((e as { codigo?: string }).codigo ?? e)
    this.deps.registrar?.('aviso', `${MODULO} ${c.id}: no se pudo elegir por la voz: ${codigo}`)
  }

  /** Lo que se oye en la canción; se escucha una sola vez por corrida. */
  private async oir(c: Corrida): Promise<ResultadoTranscribir> {
    c.oido ??= await this.deps.voz!.transcribir(c.id, c.ctl.signal)
    this.vivo(c)
    return c.oido
  }

  /** Alinea unas líneas; si son las mismas de la última vez, reutiliza el resultado con sus ids. */
  private async alinear(
    c: Corrida,
    lineas: readonly { id: string; texto: string }[]
  ): Promise<LineaAlineada[]> {
    const textos = JSON.stringify(lineas.map((l) => l.texto.trim()))
    if (c.alineada?.textos === textos && c.alineada.lineas.length === lineas.length) {
      return c.alineada.lineas.map((a, i) => ({ ...a, id: lineas[i]!.id }))
    }
    const r = await this.deps.voz!.sincronizar(
      c.id,
      lineas.map((l) => ({ id: l.id, texto: l.texto })),
      c.ctl.signal
    )
    this.vivo(c)
    c.alineada = { textos, lineas: r }
    return r
  }

  /** La app pondrá los tiempos de esta canción: los que traiga la letra no cuentan. */
  private quiereSincronizar(id: string): boolean {
    return (
      this.deps.letras.aplicarSincronia !== undefined &&
      this.deps.biblioteca.obtener(id)?.fuente.eleccion?.sincronizar !== false &&
      this.puedeOir(id, 'sincronizar')
    )
  }

  private encajeDe(
    lineas: ResultadoBusquedaLetra['candidatos'][number]['lineas'],
    nivel: NivelBase
  ): CandidatoEvaluado['encaje'] {
    const r = evaluarEncajeConPicos(
      { lineas, offset_ms: 0 },
      { pasoMs: nivel.pasoMs, pares: nivel.pares },
      { duracionMs: nivel.duracionMs }
    )
    return {
      veredicto: r.veredicto,
      desfaseMs: Math.round(r.desfaseMs),
      limitacion: r.limitacion
    }
  }

  private puedeOir(id: string, tarea: 'sincronizar' | 'transcribir'): boolean {
    const cancion = this.deps.biblioteca.obtener(id)
    return cancion !== null && (this.deps.voz?.disponible(tarea, cancion) ?? false)
  }

  /** Escribe la letra desde la voz (ADR 0047). `false` si la corrida termina: no se entendió nada. */
  private async pasoTranscribir(c: Corrida): Promise<boolean> {
    const { id } = c
    if (contarLineas(this.deps.biblioteca.obtener(id)?.letra) > 0) return true
    await this.fijar(c, { paso: 'transcribiendo' })
    let r: ResultadoTranscribir
    try {
      r = await this.sinInventadas(c, await this.oir(c))
    } catch (e) {
      this.vivo(c)
      const codigo = (e as { codigo?: string }).codigo ?? 'ERROR_INTERNO'
      this.deps.registrar?.('aviso', `${MODULO} ${id}: no se pudo escribir la letra: ${codigo}`)
      await this.fijar(
        c,
        codigo === 'LETRA_NO_ENCONTRADA'
          ? { estado: 'sin_letra', paso: null }
          : { estado: 'error', paso: null, error: { codigo, mensaje: '' } }
      )
      return false
    }
    this.vivo(c)
    // El usuario pudo poner una letra mientras tanto: nunca se sustituye.
    if (contarLineas(this.deps.biblioteca.obtener(id)?.letra) > 0) return true
    await this.escribirLetra(c, async () => {
      await this.deps.letras.guardar(
        {
          cancionId: id,
          origen: 'manual',
          lrclib_id: null,
          lineas: lineasTranscritas(r)
        },
        { porPreparacion: true, coros: true }
      )
    })
    c.propia = true
    const escritas = (this.deps.biblioteca.obtener(id)?.letra?.lineas ?? []).filter(
      (l) => l.tipo === 'linea'
    )
    if (escritas.length === r.lineas.length)
      escritas.forEach((l, i) => r.lineas[i]!.dudosa && c.dudosas.add(l.id))
    this.deps.registrar?.('info', `${MODULO} ${id}: letra escrita desde la voz (${r.idioma})`)
    return true
  }

  /**
   * Quita lo que el modelo se inventó donde no se canta: al alinearlo, no aparece en la voz (ADR 0051). Sin
   * «Sincronizar» no se puede saber y se queda todo.
   */
  private async sinInventadas(c: Corrida, r: ResultadoTranscribir): Promise<ResultadoTranscribir> {
    if (!this.quiereSincronizar(c.id)) return r
    let fuera: Set<string>
    try {
      fuera = inventadas(
        await this.alinear(
          c,
          r.lineas.map((l, i) => ({ id: String(i), texto: l.texto }))
        ),
        new Map(r.lineas.map((l, i) => [String(i), l.texto]))
      )
    } catch (e) {
      this.vivo(c)
      this.avisarSinOir(c, e)
      return r
    }
    if (fuera.size === 0) return r
    this.deps.registrar?.(
      'info',
      `${MODULO} ${c.id}: líneas oídas que no están en la voz=${String(fuera.size)}`
    )
    const lineas = r.lineas.filter((_, i) => !fuera.has(String(i)))
    if (lineas.length === 0) throw { codigo: 'LETRA_NO_ENCONTRADA' }
    return { ...r, lineas }
  }

  /**
   * Sincroniza cada palabra con la voz (ADR 0047). `false` si no toca o no se pudo: entonces se ajustan los
   * fines como siempre. Solo con la letra intacta: los tiempos del usuario no se tocan.
   */
  private async pasoSincronizar(c: Corrida): Promise<boolean> {
    const { id } = c
    const cancion = this.deps.biblioteca.obtener(id)
    if (
      !cancion?.letra ||
      cancion.letra.intacta !== true ||
      cancion.estado !== 'borrador' ||
      !this.quiereSincronizar(id)
    ) {
      return false
    }
    await this.fijar(c, { paso: 'sincronizando' })
    const lineas = cancion.letra.lineas.filter((l) => l.tipo === 'linea')
    let alineadas: LineaAlineada[]
    try {
      alineadas = await this.alinear(c, lineas)
    } catch (e) {
      this.vivo(c)
      this.deps.registrar?.(
        'aviso',
        `${MODULO} ${id}: no se pudo sincronizar con la voz: ${String((e as { codigo?: string }).codigo ?? e)}`
      )
      return false
    }
    this.vivo(c)
    const escuchada = c.alineada?.lineas
    // Solo en la letra que puso la app: los versos que escribió o eligió el usuario se quedan como están.
    const partida =
      c.propia || cancion.preparacion?.eleccion?.por === 'app'
        ? partirVersosLargos(cancion.letra.lineas, alineadas)
        : null
    if (partida) {
      alineadas = partida.alineadas
      for (const [nueva, de] of partida.origen) if (c.dudosas.has(de)) c.dudosas.add(nueva)
    }
    let r: { lineas: number } | null = null
    await this.escribirLetra(c, async () => {
      r = await this.deps.letras.aplicarSincronia!(
        id,
        alineadas,
        c.dudosas,
        partida && partida.origen.size > 0 ? partida.lineas : undefined
      )
    })
    const puestas = (r as { lineas: number } | null)?.lineas ?? 0
    if (puestas === 0) return false
    await this.fijar(c, { fines: { metodo: 'alineacion', lineas: puestas } })
    this.deps.registrar?.('info', `${MODULO} ${id}: líneas sincronizadas=${puestas}`)
    if (escuchada)
      await this.deps.valorar?.(id, c.ctl.signal, {
        escuchada,
        aplicada: alineadas,
        antes: cancion.letra
      })
    this.vivo(c)
    return true
  }

  /** Ajustar los fines: «Ajustar los silencios» en su variante prudente (ADR 0025 §2, 0153 §11). */
  private async pasoFines(c: Corrida, nivel: NivelBase | null): Promise<void> {
    const { id } = c
    const cancion = this.deps.biblioteca.obtener(id)
    const letra = cancion?.letra
    // Solo con la letra intacta o con la confirmación del usuario (`finesSinMarca`): un tiempo tocado por
    // el usuario no se toca (solo se ponen fines donde no hay). Sin picos no hay fines.
    if (
      !cancion ||
      !letra ||
      !nivel ||
      (letra.intacta !== true && !c.finesSinMarca) ||
      cancion.estado !== 'borrador'
    ) {
      return
    }
    await this.fijar(c, { paso: 'ajustando_fines' })
    const propuesta = proponerAjusteSilenciosSinSolapes(
      letra,
      detectarVoz({ pasoMs: nivel.pasoMs, pares: nivel.pares }),
      {
        duracionMs: nivel.duracionMs,
        espera: ESPERA_LEGADA,
        soloFinesAutomaticos: true,
        activarComodin: false,
        origenFin: 'preparacion'
      }
    )
    const fines = new Map(propuesta.cambios.map((x) => [x.id, x.finDespues]))
    let puestos: number | null = 0
    await this.escribirLetra(c, async () => {
      puestos = await this.deps.letras.aplicarFinesPreparacion(id, fines)
    })
    if (puestos === null) {
      // El editor tiene la canción: no se da el paso por hecho; se pone al cerrarlo (0394).
      this.finesAplazados.add(id)
      this.deps.registrar?.('info', `${MODULO} ${id}: fines aplazados (editor abierto)`)
      return
    }
    await this.fijar(c, { fines: { metodo: 'silencios', lineas: puestos } })
    this.deps.registrar?.('info', `${MODULO} ${id}: fines puestos=${puestos}`)
  }

  /** El editor soltó la canción: si sus fines estaban aplazados, se intentan (0394). */
  private alLiberarEdicion(id: string): void {
    if (!this.finesAplazados.delete(id)) return
    const trabajo = this.ponerFinesAplazados(id)
      .catch((e: unknown) =>
        this.deps.registrar?.('error', `${MODULO} ${id}: fines aplazados: ${String(e)}`)
      )
      .finally(() => this.listas.delete(trabajo))
    this.listas.add(trabajo)
  }

  private async ponerFinesAplazados(id: string): Promise<void> {
    if (this.corridas.has(id)) return
    const cancion = this.deps.biblioteca.obtener(id)
    const p = cancion?.preparacion
    if (
      !cancion ||
      !p ||
      cancion.estado !== 'borrador' ||
      p.estado !== 'lista_para_revisar' ||
      p.fines ||
      cancion.letra?.intacta !== true ||
      this.deps.edicionBloqueada()
    ) {
      return
    }
    const nivel = await this.deps.picos.nivelBase(id)
    if (!nivel) return
    const propuesta = proponerAjusteSilenciosSinSolapes(
      cancion.letra,
      detectarVoz({ pasoMs: nivel.pasoMs, pares: nivel.pares }),
      {
        duracionMs: nivel.duracionMs,
        espera: ESPERA_LEGADA,
        soloFinesAutomaticos: true,
        activarComodin: false,
        origenFin: 'preparacion'
      }
    )
    const fines = new Map(propuesta.cambios.map((x) => [x.id, x.finDespues]))
    const puestos = await this.deps.letras.aplicarFinesPreparacion(id, fines)
    if (puestos === null) {
      this.finesAplazados.add(id)
      return
    }
    const actual = this.deps.biblioteca.obtener(id)
    if (!actual?.preparacion) return
    const n = (await this.deps.contarDudosas(actual)) ?? { dudosas: 0, importantes: 0 }
    const ultimo = this.deps.biblioteca.obtener(id)?.preparacion
    if (!ultimo) return
    await this.escribirRegistro(id, {
      ...ultimo,
      fines: { metodo: 'silencios', lineas: puestos },
      dudosas: n.dudosas,
      dudosas_importantes: n.importantes
    })
    this.deps.registrar?.('info', `${MODULO} ${id}: fines aplazados puestos=${puestos}`)
  }

  // --- Escritura y espera ------------------------------------------------------------------------

  /** Escribe la letra respetando `EDICION_BLOQUEADA` y sin tomar el cambio por una edición del usuario. */
  private async escribirLetra(c: Corrida, escribir: () => Promise<void>): Promise<void> {
    while (this.deps.edicionBloqueada()) {
      // Una sesión en vivo puede durar horas: que las separaciones no esperen por esta canción.
      this.soltarVoz(c)
      await this.esperar(this.sondeoMs, c.ctl.signal)
      this.vivo(c)
    }
    this.vivo(c)
    c.escribiendo = true
    try {
      await escribir()
    } finally {
      c.escribiendo = false
      c.firma = firmaDeLetra(this.deps.biblioteca.obtener(c.id))
    }
  }

  /** Lanza `Detenida` si la corrida se detuvo o la canción ya no existe. */
  private vivo(c: Corrida): void {
    const razon: unknown = c.ctl.signal.reason
    if (c.ctl.signal.aborted) throw razon instanceof Detenida ? razon : new Detenida('cancelar')
    if (!this.deps.biblioteca.obtener(c.id)) throw new Detenida('eliminar')
  }

  /** Espera a que `decidir` devuelva algo con la canción; se reevalúa en cada escritura de la biblioteca. */
  private esperarCancion<T>(c: Corrida, decidir: (cancion: Cancion) => T | undefined): Promise<T> {
    return new Promise<T>((resolver, rechazar) => {
      let baja = (): void => undefined
      const acabar = (): void => {
        baja()
        c.ctl.signal.removeEventListener('abort', alAbortar)
      }
      const alAbortar = (): void => {
        acabar()
        const razon: unknown = c.ctl.signal.reason
        rechazar(razon instanceof Detenida ? razon : new Detenida('cancelar'))
      }
      const revisar = (): void => {
        const cancion = this.deps.biblioteca.obtener(c.id)
        if (!cancion) {
          acabar()
          return rechazar(new Detenida('eliminar'))
        }
        const v = decidir(cancion)
        if (v === undefined) return
        acabar()
        resolver(v)
      }
      c.ctl.signal.addEventListener('abort', alAbortar, { once: true })
      baja = this.deps.biblioteca.suscribir((e) => {
        if (e.id === c.id) revisar()
      })
      if (c.ctl.signal.aborted) return alAbortar()
      revisar()
    })
  }

  /** Cambia el registro de la canción (sin tocar lo que no se indica) y lo anuncia. */
  private async fijar(c: Corrida, parche: Partial<Preparacion>): Promise<void> {
    this.vivo(c)
    const cancion = this.deps.biblioteca.obtener(c.id)!
    const base: Preparacion = cancion.preparacion ?? {
      estado: 'en_curso',
      paso: null,
      origen: c.origen,
      actualizado: this.ahora().toISOString(),
      dudosas: 0,
      revisada: false
    }
    const siguiente: Preparacion = {
      ...base,
      origen: c.origen,
      ...parche,
      actualizado: this.ahora().toISOString()
    }
    await this.escribirRegistro(c.id, siguiente)
  }

  private async escribirRegistro(id: string, preparacion: Preparacion | null): Promise<void> {
    await this.deps.biblioteca.actualizar(id, { preparacion })
    if (preparacion) this.deps.emitir?.({ id, preparacion })
  }

  private async alAcabarMal(c: Corrida, e: unknown): Promise<void> {
    const { id } = c
    if (!(e instanceof Detenida)) {
      // Un fallo inesperado deja la canción en `error` con su código; nunca rompe la cola.
      const codigo = e instanceof ErrorLrclib ? e.codigo : 'ERROR_INTERNO'
      this.deps.registrar?.('error', `${MODULO} ${id}: ${codigo}: ${String(e)}`)
      await this.escribirParada(
        c,
        (p) => ({
          ...p,
          estado: 'error',
          paso: null,
          error: { codigo, mensaje: e instanceof Error ? e.message.slice(0, 300) : '' }
        }),
        true
      )
      return
    }
    if (e.motivo === 'eliminar') return
    this.deps.registrar?.('info', `${MODULO} ${id}: detenida (${e.motivo})`)
    await this.escribirParada(c, (p) => ({
      ...p,
      estado: 'detenida',
      error: e.motivo === 'cierre' ? { codigo: 'CIERRE', mensaje: '' } : null
    }))
  }

  /**
   * Deja el registro tras detenerse o fallar. Si la corrida no había hecho nada (no había registro antes
   * y no guardó ni búsqueda ni elección), retira el campo: es como si nunca hubiera empezado.
   */
  private async escribirParada(
    c: Corrida,
    cambiar: (p: Preparacion) => Preparacion,
    siempreRegistro = false
  ): Promise<void> {
    const p = this.deps.biblioteca.obtener(c.id)?.preparacion
    if (!p) return
    const sinHacerNada = c.sinRegistroPrevio && !p.busqueda && !p.eleccion && !p.fines
    try {
      if (sinHacerNada && !siempreRegistro) await this.escribirRegistro(c.id, null)
      else
        await this.escribirRegistro(c.id, {
          ...cambiar(p),
          actualizado: this.ahora().toISOString()
        })
    } catch {
      // La canción pudo desaparecer entre medias: no hay nada que escribir.
    }
  }

  // --- Cambios en la biblioteca ------------------------------------------------------------------

  private alCambiarCancion(e: EventoCancion): void {
    if (e.eliminada) {
      this.firmasDudosas.delete(e.id)
      void this.detener(e.id, 'eliminar')
      return
    }
    const cancion = this.deps.biblioteca.obtener(e.id)
    if (!cancion) return
    const c = this.corridas.get(e.id)
    if (c) {
      this.vigilarUsuario(c, cancion)
      return
    }
    if (cancion.preparacion) this.recontarSiCambia(cancion)
  }

  /**
   * Edición del usuario durante la corrida (ADR 0025 §2): si cambia tiempos o texto de una letra que ya
   * existía y no los escribe la corrida, se detiene. Que aparezca una letra (la eligió el usuario) no la
   * detiene: sigue sin sustituirla y solo la comprueba (spec 04, F5-P7).
   */
  private vigilarUsuario(c: Corrida, cancion: Cancion): void {
    if (c.escribiendo) return
    const firma = firmaDeLetra(cancion)
    if (c.firma !== null && firma !== c.firma) {
      c.ctl.abort(new Detenida('usuario'))
      return
    }
    c.firma = firma
  }

  /** Recuento de dudosas tras cada escritura de la letra de una canción con registro (ADR 0024 §3). */
  private recontarSiCambia(cancion: Cancion): void {
    const firma = JSON.stringify([cancion.letra, cancion.metadatos.duracion_ms])
    if (this.firmasDudosas.get(cancion.id) === firma) return
    this.firmasDudosas.set(cancion.id, firma)
    const previo = this.recuentos.get(cancion.id) ?? Promise.resolve()
    const tarea = previo.then(() => this.recontar(cancion.id)).catch(() => undefined)
    this.recuentos.set(cancion.id, tarea)
    void tarea.finally(() => {
      if (this.recuentos.get(cancion.id) === tarea) this.recuentos.delete(cancion.id)
    })
  }

  private async recontar(id: string): Promise<void> {
    const cancion = this.deps.biblioteca.obtener(id)
    if (!cancion?.preparacion || this.corridas.has(id)) return
    const n = (await this.deps.contarDudosas(cancion)) ?? { dudosas: 0, importantes: 0 }
    const actual = this.deps.biblioteca.obtener(id)?.preparacion
    if (!actual || this.corridas.has(id)) return
    if (actual.dudosas === n.dudosas && actual.dudosas_importantes === n.importantes) return
    await this.escribirRegistro(id, {
      ...actual,
      dudosas: n.dudosas,
      dudosas_importantes: n.importantes
    })
  }

  /** Espera a que acaben las corridas y los recuentos en vuelo (pruebas y cierre). */
  async enReposo(): Promise<void> {
    await Promise.all([
      ...[...this.corridas.values()].map((c) => c.fin),
      ...this.listas,
      ...this.recuentos.values()
    ])
  }
}
