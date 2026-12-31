import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Cancion } from '../../shared'
import { DiarioPendientes, type EntradaPendiente } from '../trabajos/diario'
import { ColaPreparacion } from './cola'
import type { EventoCorrida } from './servicio'

/** Cada estado del diario que llega al disco: un cierre brusco deja uno cualquiera de ellos. */
const escrito = vi.hoisted(() => ({ estados: [] as unknown[][] }))
vi.mock('../persistencia', async (original) => {
  const real = await original<typeof import('../persistencia')>()
  return {
    ...real,
    escribirJsonAtomico: (ruta: string, datos: unknown) => {
      escrito.estados.push(structuredClone(datos) as unknown[])
      return real.escribirJsonAtomico(ruta, datos)
    }
  }
})

const IDS = Array.from({ length: 36 }, (_, i) => `c${String(i)}`)
let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'shinobi-brusco-'))
  escrito.estados = []
})
afterEach(() => rm(dir, { recursive: true, force: true }))

/** Abre la app con lo que haya en el disco. Nada la cierra: la siguiente apertura es tras una caída. */
async function abrir() {
  const diario = new DiarioPendientes(dir)
  await diario.cargar()
  let corrida: (e: EventoCorrida) => void = () => undefined
  const retomadas: string[] = []
  const cola = new ColaPreparacion({
    gestor: {
      suscribir: () => () => undefined,
      listar: () => [],
      fijarFreno: () => undefined,
      reanudarCola: () => undefined
    },
    preparacion: {
      suscribirCorridas: (cb) => ((corrida = cb), () => undefined),
      iniciar: (id, origen) => {
        retomadas.push(id)
        corrida({ tipo: 'inicio', id, origen })
        return true
      },
      ids: () => retomadas
    },
    biblioteca: {
      obtener: () =>
        ({
          pasos: { fuente: { estado: 'completado' }, separacion: { estado: 'completado' } }
        }) as Cancion
    },
    config: {
      obtener: () => ({ preparacion: { automatica: true, pausada: false } }),
      actualizar: () => Promise.resolve()
    },
    diario,
    estimarMin: () => null,
    reintentarDescarga: () => Promise.resolve(),
    separar: () => Promise.resolve(),
    emitirTanda: () => undefined,
    emitirReanudada: () => undefined
  })
  cola.arrancar()
  await cola.reanudarAlAbrir()
  return { cola, diario, retomadas }
}

async function dejarPendientes(): Promise<void> {
  const diario = new DiarioPendientes(dir)
  for (const id of IDS) diario.alta(id, 'preparacion')
  await diario.vaciar()
  escrito.estados = []
}

it('un cierre brusco justo después de abrir no pierde ninguna de las 36 pendientes', async () => {
  await dejarPendientes()
  const { diario } = await abrir()
  await diario.vaciar()
  expect(escrito.estados.length).toBeGreaterThan(0)
  for (const estado of escrito.estados as EntradaPendiente[][]) {
    expect(estado.map((e) => e.cancionId)).toStrictEqual(IDS)
  }
})

it('las que esperan su turno se retoman tras cada caída; la que se escuchaba en dos seguidas, no', async () => {
  await dejarPendientes()
  for (let caida = 0; caida < 2; caida++) {
    const { cola, diario, retomadas } = await abrir()
    expect(retomadas).toStrictEqual(IDS)
    // La primera es la única que el worker llega a escuchar antes de la caída.
    cola.escuchando('c0', true)
    await diario.vaciar()
  }
  expect((await abrir()).retomadas).toStrictEqual(IDS.slice(1))
})
