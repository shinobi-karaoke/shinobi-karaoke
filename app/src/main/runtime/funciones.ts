import { readFileSync, promises as fsp } from 'node:fs'
import { join } from 'node:path'
import {
  bytesModeloFuncion,
  conRequisitos,
  esCodigoError,
  funcionesInstaladas,
  requisitosDe,
  type CodigoError,
  type FuncionId
} from '../../shared'
import { escribirJsonAtomico } from '../persistencia'
import {
  interpreteVenv,
  leerMarcador,
  type DependenciasGestor,
  type GestorRuntime,
  type Marcador
} from './gestor'
import { totalModelo, type ModeloDescargable } from './modelos'
import { argumentosComprobar, argumentosInstalar, requisitosDeIa } from './requisitos'
import { ErrorRuntime, clasificarStderr, entornoUv } from './uv'

/**
 * Añade y quita funciones opcionales con la app en marcha (ADR 0047 §4). Nunca cambia
 * `instalacion.estado`: mientras trabaja, o si falla, el motor que ya había sigue sirviendo.
 */

export type PiezaFuncion = 'ia' | FuncionId

export interface EstadoFunciones {
  instaladas: FuncionId[]
  /** Pedidas y sin terminar, en orden. */
  pendientes: FuncionId[]
  /** Lo que se descarga ahora; `null` en reposo. */
  actual: { pieza: PiezaFuncion; bytes: number; total: number } | null
  error: { pieza: PiezaFuncion; codigo: CodigoError; mensaje: string } | null
}

export interface InstaladorFunciones {
  estado(): EstadoFunciones
  /** Funciones con su modelo, pero sin los paquetes de voz de esta versión (reparación o actualización). */
  porReponer(): FuncionId[]
  /** Añade funciones y lo que necesiten. Si ya hay una instalación en marcha, se suman a la cola. */
  instalar(ids: readonly FuncionId[]): Promise<EstadoFunciones>
  /** Detiene lo que esté en curso. Lo descargado se conserva para continuar. */
  cancelar(): Promise<void>
  /** Borra el modelo de una función. Las canciones no cambian. */
  quitar(id: FuncionId): Promise<void>
  suscribir(cb: (e: EstadoFunciones) => void): () => void
}

export type DependenciasFunciones = Pick<
  DependenciasGestor,
  | 'datos'
  | 'manifiesto'
  | 'config'
  | 'deteccion'
  | 'ejecutorUv'
  | 'diagnosticador'
  | 'descargador'
  | 'medidor'
  | 'espacio'
  | 'raizRecursos'
  | 'rutaCodigoWorker'
  | 'registro'
  | 'envBase'
  | 'plataformaSO'
  | 'intervaloMedicionMs'
> & {
  gestor: Pick<GestorRuntime, 'instalando' | 'descargarModelo'>
  /** ¿Se está usando ahora el modelo de esta función? No se quita mientras tanto. */
  enUso?(id: FuncionId): boolean
}

class Cancelada extends Error {}

/** Las que necesitan, además de los componentes de IA, los paquetes de voz del manifiesto. */
const usaVoz = (id: FuncionId): boolean => id !== 'separar'

export function crearInstaladorFunciones(deps: DependenciasFunciones): InstaladorFunciones {
  const dirRuntime = join(deps.datos, 'runtime')
  const dirModelos = join(deps.datos, 'modelos')
  const dirCache = join(dirRuntime, 'cache-uv')
  const python = interpreteVenv(dirRuntime, deps.plataformaSO ?? process.platform)
  /** Dentro del entorno: si una reparación lo recrea, los paquetes de voz faltan y se reponen. */
  const marcaVoz = join(dirRuntime, 'venv', 'shinobi-voz.json')
  const oyentes = new Set<(e: EstadoFunciones) => void>()
  let pendientes: FuncionId[] = []
  let actual: EstadoFunciones['actual'] = null
  let error: EstadoFunciones['error'] = null
  let enCurso: Promise<EstadoFunciones> | null = null
  let control: AbortController | null = null

  const estado = (): EstadoFunciones => ({
    instaladas: funcionesInstaladas(deps.config.obtener()),
    pendientes: [...pendientes],
    actual: actual && { ...actual },
    error: error && { ...error }
  })
  const publicar = (): void => {
    const e = estado()
    for (const cb of [...oyentes]) cb(e)
  }

  const comprobarEspacio = async (necesario: number): Promise<void> => {
    const libre = await deps.espacio.bytesLibres(deps.datos)
    if (libre < necesario)
      throw new ErrorRuntime(
        'SIN_ESPACIO',
        `Faltan ${String(Math.ceil(necesario - libre))} bytes de espacio libre`
      )
  }

  /** Componentes de IA sobre el motor básico: instala solo la diferencia y confirma el equipo. */
  const ordenUv = (señal: AbortSignal) => {
    const env = entornoUv(dirRuntime, deps.envBase)
    return async (args: string[]): Promise<void> => {
      const r = await deps.ejecutorUv.ejecutar(['--no-config', ...args], { env, señal })
      if (r.cancelado || señal.aborted) throw new Cancelada()
      if (r.codigo !== 0) {
        const texto = r.ultimasLineas.join('\n')
        throw new ErrorRuntime(
          clasificarStderr(texto),
          `uv ${args[0] ?? ''} terminó con código ${String(r.codigo)}`,
          texto
        )
      }
    }
  }

  function vozLista(): boolean {
    try {
      const { sha256 } = JSON.parse(readFileSync(marcaVoz, 'utf8')) as { sha256?: unknown }
      return Object.values(deps.manifiesto.voz).some((v) => v.sha256_requisitos === sha256)
    } catch {
      return false
    }
  }

  /** Paquetes de sincronizar y escribir la letra (eSpeak NG, faster-whisper). */
  async function anadirVoz(señal: AbortSignal): Promise<void> {
    if (vozLista()) return
    const { plataforma } = await deps.deteccion.requisitosPrevios()
    const voz = plataforma ? deps.manifiesto.voz[plataforma] : undefined
    if (!voz) throw new ErrorRuntime('PLATAFORMA_NO_SOPORTADA', 'Sin paquetes de voz')
    actual = { pieza: 'ia', bytes: 0, total: voz.bytes_descarga }
    publicar()
    await comprobarEspacio(voz.espacio_requerido)
    const uv = ordenUv(señal)
    await uv(
      argumentosInstalar({
        python,
        rutaCodigoWorker: deps.rutaCodigoWorker,
        requisitos: join(deps.raizRecursos, voz.requisitos),
        sinDependencias: true
      })
    )
    await escribirJsonAtomico(marcaVoz, { sha256: voz.sha256_requisitos })
  }

  async function anadirIa(señal: AbortSignal): Promise<void> {
    if (deps.config.obtener().instalacion.nivel === 'ia') return
    const { plataforma, perfil } = await deps.deteccion.requisitosPrevios()
    const completos =
      plataforma && perfil ? requisitosDe(deps.manifiesto, plataforma, perfil) : null
    const basico = plataforma ? deps.manifiesto.basico[plataforma] : undefined
    if (!plataforma || !perfil || !completos || !basico)
      throw new ErrorRuntime('PLATAFORMA_NO_SOPORTADA', 'Sin componentes de IA para este equipo')

    const total = Math.max(0, completos.bytes_descarga - basico.bytes_descarga)
    actual = { pieza: 'ia', bytes: 0, total }
    publicar()
    await comprobarEspacio(completos.espacio_requerido - (await deps.medidor.bytes(dirRuntime)))

    const uv = ordenUv(señal)
    const leer = (r: string): Promise<string> => fsp.readFile(join(deps.raizRecursos, r), 'utf8')
    const lista = join(dirRuntime, 'requisitos-ia.txt')
    await fsp.writeFile(
      lista,
      requisitosDeIa(await leer(completos.requisitos), await leer(basico.requisitos)),
      'utf8'
    )
    const denominador = completos.bytes_cache ?? total
    const reloj = setInterval(() => {
      void deps.medidor.bytes(dirCache).then((b) => {
        if (actual?.pieza !== 'ia' || denominador <= 0) return
        const bytes = Math.min((b * total) / denominador, total * 0.99)
        if (bytes <= actual.bytes) return
        actual.bytes = bytes
        publicar()
      })
    }, deps.intervaloMedicionMs ?? 500)
    try {
      await uv(
        argumentosInstalar({
          python,
          rutaCodigoWorker: deps.rutaCodigoWorker,
          requisitos: lista,
          sinDependencias: true
        })
      )
      await uv(argumentosComprobar(python))
    } finally {
      clearInterval(reloj)
      await fsp.rm(lista, { force: true })
    }

    const d = await deps.diagnosticador.diagnosticar({
      perfilPrevisto: perfil,
      interprete: python,
      rutaCodigoWorker: deps.rutaCodigoWorker,
      señal
    })
    if (señal.aborted) throw new Cancelada()
    const marcador = await leerMarcador(dirRuntime)
    const nuevo: Marcador = {
      manifiesto_version: deps.manifiesto.version,
      plataforma,
      perfil,
      sha256_requisitos: completos.sha256_requisitos,
      python: marcador?.python ?? deps.manifiesto.python.version,
      fecha: new Date().toISOString()
    }
    // El marcador va antes que el nivel: si la app se cierra entre medias, al arrancar se ve que no
    // coinciden y se repara, en vez de dar por buenos unos componentes que no están.
    await escribirJsonAtomico(join(dirRuntime, 'instalado.json'), nuevo)
    await deps.config.actualizar({
      instalacion: {
        nivel: 'ia',
        perfil_hardware: d.perfil,
        motivo_rebaja: d.motivo_rebaja,
        hardware: { gpu: d.gpu, vram_mb: d.vram_mb }
      }
    })
    await uv(['cache', 'clean']).catch((e: unknown) => {
      if (e instanceof Cancelada) throw e
      deps.registro?.escribir('aviso', 'runtime', `uv cache clean falló: ${String(e)}`)
    })
  }

  const modeloDe = (id: FuncionId): { modelo: ModeloDescargable; carpeta: string } => {
    const f = deps.manifiesto.modelos_funciones.find((m) => m.funcion === id)
    const [principal, ...extra] = f?.archivos ?? []
    if (!f || !principal)
      throw new ErrorRuntime('MODELO_NO_DISPONIBLE', `El manifiesto no tiene ${id}`)
    return {
      modelo: { id, licencia: f.licencia, provisional: false, ...principal, extra },
      carpeta: join(dirModelos, f.carpeta)
    }
  }

  async function anadirModelo(id: FuncionId, señal: AbortSignal): Promise<void> {
    actual = { pieza: id, bytes: 0, total: bytesModeloFuncion(deps.manifiesto, id) ?? 0 }
    publicar()
    const alProgreso = (p: { bytes: number; total: number }): void => {
      actual = { pieza: id, ...p }
      publicar()
    }
    if (id === 'separar') {
      await comprobarEspacio(actual.total)
      await deps.gestor.descargarModelo('calidad', señal, alProgreso)
      return
    }
    const { modelo, carpeta } = modeloDe(id)
    await comprobarEspacio(totalModelo(modelo) - (await deps.medidor.bytes(carpeta)))
    await deps.descargador.descargar(modelo, {
      dirModelos: carpeta,
      señal,
      alProgreso,
      ...(deps.registro ? { registro: deps.registro } : {})
    })
    const { modelos } = deps.config.obtener().funciones
    await deps.config.actualizar({ funciones: { modelos: [...new Set([...modelos, id])] } })
  }

  async function ejecutar(señal: AbortSignal): Promise<EstadoFunciones> {
    try {
      for (let id = pendientes[0]; id !== undefined; id = pendientes[0]) {
        await anadirIa(señal)
        if (usaVoz(id)) await anadirVoz(señal)
        if (!funcionesInstaladas(deps.config.obtener()).includes(id)) await anadirModelo(id, señal)
        if (señal.aborted) throw new Cancelada()
        pendientes = pendientes.filter((p) => p !== id)
        publicar()
      }
    } catch (e) {
      if (!(e instanceof Cancelada) && !señal.aborted) {
        const codigo = (e as { codigo?: unknown }).codigo
        error = {
          pieza: actual?.pieza ?? pendientes[0] ?? 'ia',
          codigo: esCodigoError(codigo) ? codigo : 'ERROR_INTERNO',
          mensaje: e instanceof Error ? e.message : String(e)
        }
        deps.registro?.escribir(
          'error',
          'runtime',
          `Función «${error.pieza}» sin instalar: ${error.codigo}: ${error.mensaje}`
        )
      }
      pendientes = []
    } finally {
      actual = null
    }
    return estado()
  }

  return {
    estado,
    porReponer() {
      return vozLista() ? [] : funcionesInstaladas(deps.config.obtener()).filter(usaVoz)
    },
    instalar(ids) {
      const { instalacion } = deps.config.obtener()
      if (instalacion.estado !== 'completa' || deps.gestor.instalando())
        return Promise.reject(
          new ErrorRuntime('RUNTIME_NO_DISPONIBLE', 'El motor básico aún no está listo')
        )
      const ya = funcionesInstaladas(deps.config.obtener())
      pendientes = conRequisitos([...pendientes, ...ids]).filter(
        (f) => !ya.includes(f) || (usaVoz(f) && !vozLista())
      )
      if (enCurso) {
        publicar()
        return enCurso
      }
      error = null
      const ctrl = new AbortController()
      control = ctrl
      enCurso = (async () => {
        const { elegidas } = deps.config.obtener().funciones
        if (elegidas !== null)
          await deps.config.actualizar({
            funciones: { elegidas: conRequisitos([...elegidas, ...ids]) }
          })
        return ejecutar(ctrl.signal)
      })().finally(() => {
        enCurso = null
        control = null
        publicar()
      })
      return enCurso
    },
    async cancelar() {
      control?.abort()
      await enCurso?.catch(() => undefined)
    },
    async quitar(id) {
      if (enCurso || deps.enUso?.(id)) throw new ErrorRuntime('EN_CURSO', `«${id}» se está usando`)
      const c = deps.config.obtener()
      // Primero se deja de contar con él: un cierre a medias no puede dar por bueno un modelo borrado.
      const elegidas = (c.funciones.elegidas ?? funcionesInstaladas(c)).filter((f) => f !== id)
      if (id === 'separar') {
        await deps.config.actualizar({
          funciones: { elegidas },
          separacion: { modelos_descargados: [] }
        })
        for (const m of deps.manifiesto.modelos)
          for (const a of [m.archivo, ...m.extra.map((x) => x.archivo)])
            await fsp.rm(join(dirModelos, a), { force: true })
      } else {
        await deps.config.actualizar({
          funciones: { elegidas, modelos: c.funciones.modelos.filter((f) => f !== id) }
        })
        await fsp.rm(modeloDe(id).carpeta, { recursive: true, force: true })
      }
      publicar()
    },
    suscribir(cb) {
      oyentes.add(cb)
      return () => oyentes.delete(cb)
    }
  }
}
