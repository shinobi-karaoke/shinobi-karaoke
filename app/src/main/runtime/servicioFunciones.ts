import { totalmem } from 'node:os'
import {
  FUNCIONES,
  FUNCIONES_LISTAS,
  aptitud,
  bytesModeloFuncion,
  conRequisitos,
  descargaPrevista,
  espacioNecesario,
  funcionesInstaladas,
  puedeSeparar,
  type FuncionId,
  type Manifiesto
} from '../../shared'
import type { EstadoFuncionesIpc } from '../../shared/ipc'
import type { ServicioConfig } from '../configuracion'
import type { ServicioDeteccion } from './deteccion'
import type { InstaladorFunciones } from './funciones'

/** Funciones opcionales para la interfaz (ADR 0047): catálogo con tamaños y aptitud, y su instalación. */
export interface ServicioFunciones {
  estado(): Promise<EstadoFuncionesIpc>
  /** Empieza a añadirlas y responde al momento; el avance llega por `alCambiar`. */
  instalar(ids: readonly FuncionId[]): void
  cancelar(): Promise<void>
  quitar(id: FuncionId): Promise<void>
  /** Retoma lo elegido y sin instalar: al terminar el motor básico y al abrir la app. */
  retomar(): void
  alCambiar(cb: (e: EstadoFuncionesIpc) => void): () => void
}

export function crearServicioFunciones(deps: {
  manifiesto: Manifiesto
  config: ServicioConfig
  deteccion: Pick<ServicioDeteccion, 'requisitosPrevios'>
  instalador: InstaladorFunciones
  ramBytes?: () => number
  registrar?: (nivel: 'info' | 'aviso' | 'error', mensaje: string) => void
}): ServicioFunciones {
  const { manifiesto, config, instalador } = deps

  async function estado(): Promise<EstadoFuncionesIpc> {
    const previos = await deps.deteccion.requisitosPrevios()
    const c = config.obtener()
    // Una instalación anterior sin el archivo del modelo lo baja sola al separar: para la interfaz, la tiene.
    const instaladas =
      c.instalacion.estado === 'completa' && puedeSeparar(c)
        ? conRequisitos(['separar', ...funcionesInstaladas(c)])
        : funcionesInstaladas(c)
    const { plataforma } = previos
    const perfil = c.instalacion.perfil_hardware ?? previos.perfil ?? 'cpu'
    const ramBytes = (deps.ramBytes ?? totalmem)()
    const instalado = {
      basico: c.instalacion.estado === 'completa',
      ia: c.instalacion.estado === 'completa' && c.instalacion.nivel === 'ia',
      funciones: instaladas
    }
    const vivo = instalador.estado()
    return {
      ...vivo,
      instaladas,
      ramBytes,
      gpu: previos.gpu?.nombre ?? null,
      espacioLibre: previos.espacioLibre,
      bytesBasico:
        plataforma && perfil
          ? (descargaPrevista(manifiesto, plataforma, perfil, [], instalado)?.basico ?? 0)
          : 0,
      bytesIa:
        plataforma && perfil
          ? (descargaPrevista(manifiesto, plataforma, perfil, ['separar'], instalado)?.ia ?? 0)
          : 0,
      espacioBasico:
        (plataforma && perfil && espacioNecesario(manifiesto, plataforma, perfil, [])) || 0,
      espacioIa:
        plataforma && perfil && !instalado.ia
          ? (espacioNecesario(manifiesto, plataforma, perfil, ['separar']) ?? 0)
          : 0,
      catalogo: FUNCIONES.map((id) => ({
        id,
        bytes: bytesModeloFuncion(manifiesto, id) ?? 0,
        disponible: FUNCIONES_LISTAS.includes(id),
        aptitud: perfil ? aptitud(id, { ramBytes, perfil }) : 'bien'
      }))
    }
  }

  const instalar = (ids: readonly FuncionId[]): void => {
    const listas = conRequisitos(ids).filter((f) => FUNCIONES_LISTAS.includes(f))
    if (listas.length === 0) return
    instalador.instalar(listas).catch((e: unknown) => {
      deps.registrar?.('error', `funciones: no se pudo empezar: ${String(e)}`)
    })
  }

  return {
    estado,
    instalar,
    async cancelar() {
      await instalador.cancelar()
      // Lo cancelado deja de estar elegido: si no, se volvería a descargar al abrir la app.
      const c = config.obtener()
      if (c.funciones.elegidas !== null)
        await config.actualizar({ funciones: { elegidas: funcionesInstaladas(c) } })
    },
    quitar: (id) => instalador.quitar(id),
    retomar() {
      const c = config.obtener()
      if (c.instalacion.estado !== 'completa') return
      const ya = funcionesInstaladas(c)
      const faltan = [
        ...(c.funciones.elegidas ?? []).filter((f) => !ya.includes(f)),
        ...instalador.porReponer()
      ]
      if (faltan.length > 0) instalar(faltan)
    },
    alCambiar(cb) {
      let secuencia = 0
      return instalador.suscribir(() => {
        const mia = ++secuencia
        void estado().then(
          (e) => mia === secuencia && cb(e),
          () => undefined
        )
      })
    }
  }
}
