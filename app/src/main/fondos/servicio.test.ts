import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ejecutar } from '../trabajos/worker'
import { servirMedio } from '../medios'
import { ServicioFondos } from './servicio'

let raiz: string
let dir: string
let origen: string
const progreso: (number | null)[] = []

const convertir = vi.fn(
  async (_c: string, args: unknown, o?: { alProgreso?: (m: never) => void }) => {
    await writeFile(`${(args as { salida: string }).salida}.webm`, 'video convertido')
    o?.alProgreso?.({ valor: 0.5 } as never)
    return { tipo: 'video', fps: 30, duracion_ms: 2000, ancho: 640, alto: 360 }
  }
)

const crear = (ruta: string | null = origen, trabajo: unknown = convertir): ServicioFondos =>
  new ServicioFondos({
    dir,
    dialogo: {
      showOpenDialog: () => Promise.resolve({ canceled: !ruta, filePaths: ruta ? [ruta] : [] })
    },
    ejecutar: trabajo as typeof ejecutar,
    emitirProgreso: (v) => progreso.push(v)
  })

beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'shinobi-fondos-'))
  dir = join(raiz, 'fondos')
  origen = join(raiz, 'mío.mp4')
  await writeFile(origen, 'original')
  progreso.length = 0
  convertir.mockClear()
})
afterEach(() => rm(raiz, { recursive: true, force: true }))

describe('ServicioFondos (ADR 0036)', () => {
  it('convierte, guarda por contenido y no repite el trabajo con el mismo archivo', async () => {
    const m = (await crear().elegir())!
    expect(m).toMatchObject({ tipo: 'video', fps: 30, duracion_ms: 2000 })
    expect((await readdir(dir)).sort()).toEqual([`${m.id}.json`, `${m.id}.webm`])
    expect(progreso).toEqual([null, 0.5])
    expect(await crear().elegir()).toEqual(m)
    expect(convertir).toHaveBeenCalledTimes(1)
  })

  it('cancelar el diálogo o la conversión devuelve null y no deja restos', async () => {
    expect(await crear(null).elegir()).toBeNull()
    const lento = (_c: string, args: { salida: string }, o: { señal: AbortSignal }) =>
      new Promise((_, no) => {
        void writeFile(`${args.salida}.webm`, 'a medias')
        o.señal.addEventListener('abort', () => no(new Error('cancelado')))
      })
    const s = crear(origen, lento)
    const p = s.elegir()
    await vi.waitFor(async () => expect(await readdir(dir)).toHaveLength(1))
    s.cancelar()
    expect(await p).toBeNull()
    expect(await readdir(dir)).toEqual([])
  })

  it('un error del worker llega tal cual y sin restos', async () => {
    const error = { codigo: 'FORMATO_NO_SOPORTADO' }
    await expect(crear(origen, () => Promise.reject(error)).elegir()).rejects.toBe(error)
    expect(await readdir(dir)).toEqual([])
  })

  it('al arrancar borra lo que nada usa, y nada si no se sabe', async () => {
    const s = crear()
    const m = (await s.elegir())!
    await writeFile(join(dir, `.${'c'.repeat(64)}.webm`), 'cortado')
    expect(await s.limpiarAlArrancar(null)).toBe(1)
    await s.limpiarAlArrancar(new Set([m.id]))
    expect(await readdir(dir)).toHaveLength(2)
    await s.limpiarAlArrancar(new Set())
    expect(await readdir(dir)).toEqual([])
  })

  it('el protocolo sirve solo medios por su hash, con rangos', async () => {
    const m = (await crear().elegir())!
    const pedir = (url: string, rango: string | null = null) =>
      servirMedio(join(raiz, 'biblioteca'), url, 'GET', rango)
    const r = await pedir(`shinobi-media://fondos/${m.id}.webm`, 'bytes=0-4')
    expect(r.status).toBe(206)
    expect(r.headers.get('content-type')).toBe('video/webm')
    expect(await r.text()).toBe('video')
    for (const mala of [`${m.id}.json`, '../config.json', '%2e%2e/config.json', 'x.webm'])
      expect((await pedir(`shinobi-media://fondos/${mala}`)).status).toBe(404)
  })
})
