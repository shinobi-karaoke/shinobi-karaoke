import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { OpcionesEjecucion } from '../trabajos/worker'
import { SondeoGraficos, type DependenciasGraficos } from './graficos'

let datos: string
beforeEach(async () => {
  datos = await mkdtemp(join(tmpdir(), 'shinobi-graficos-'))
})
afterEach(() => rm(datos, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }))

const respuesta = (av1: string | null, vp9: string | null = null, probado = true) => ({
  clave: 'controlador 1',
  codificadores: { mkv_av1: av1, webm_vp9: vp9 },
  probado
})
const ejecutarCon = (r: Record<string, unknown>) =>
  vi.fn<DependenciasGraficos['ejecutar']>(() => Promise.resolve(r))

it('NVIDIA: AV1 disponible y recomendado; WebM no, porque su formato no lo admite', async () => {
  const ejecutar = ejecutarCon(respuesta('av1_nvenc'))
  const s = new SondeoGraficos({ ejecutar, dirDatos: datos })
  await Promise.all([s.comprobar(), s.comprobar()])
  expect(ejecutar).toHaveBeenCalledOnce()
  expect(ejecutar.mock.calls[0]![0]).toBe('codificadores-graficos')
  expect(ejecutar.mock.calls[0]![1]).toEqual({})
  expect(s.codificador('mkv_av1')).toBe('av1_nvenc')
  expect(s.codificador('webm_vp9')).toBeNull()
  expect(s.codificador('mp4_h264')).toBeNull()
  expect(s.estado()).toEqual({
    mkv_av1: { disponible: true, motivo: null, recomendado: true },
    webm_vp9: { disponible: false, motivo: 'formato', recomendado: false }
  })
})

it('AMD e Intel se ofrecen, pero no vienen recomendados', async () => {
  const s = new SondeoGraficos({
    ejecutar: ejecutarCon(respuesta('av1_qsv', 'vp9_qsv')),
    dirDatos: datos
  })
  await s.comprobar()
  expect(s.estado().mkv_av1).toEqual({ disponible: true, motivo: null, recomendado: false })
  expect(s.estado().webm_vp9.disponible).toBe(true)
})

it('el resultado se guarda y el siguiente arranque lo entrega al worker', async () => {
  await new SondeoGraficos({
    ejecutar: ejecutarCon(respuesta('av1_nvenc')),
    dirDatos: datos
  }).comprobar()
  const guardado = JSON.parse(await readFile(join(datos, 'exportacion', 'graficos.json'), 'utf8'))
  expect(guardado).toMatchObject({ clave: 'controlador 1' })

  const ejecutar = ejecutarCon(respuesta('av1_nvenc', null, false))
  const s = new SondeoGraficos({ ejecutar, dirDatos: datos })
  await s.comprobar()
  expect(ejecutar.mock.calls[0]![1]).toEqual({
    anterior: {
      clave: 'controlador 1',
      codificadores: { mkv_av1: 'av1_nvenc', webm_vp9: null }
    }
  })
  expect(s.codificador('mkv_av1')).toBe('av1_nvenc')
})

it('sin tarjeta compatible, `sin_codificador` en los dos formatos', async () => {
  const s = new SondeoGraficos({ ejecutar: ejecutarCon(respuesta(null)), dirDatos: datos })
  await s.comprobar()
  expect(s.estado().mkv_av1.motivo).toBe('sin_codificador')
  expect(s.estado().webm_vp9.motivo).toBe('sin_codificador')
})

it('si el controlador tumba el proceso, `no_comprobado`, y no se repite en este arranque', async () => {
  const ejecutar = vi.fn(() =>
    Promise.reject({ codigo: 'PROCESO_TERMINADO', mensaje: 'murió', reintentable: true })
  )
  const s = new SondeoGraficos({ ejecutar, dirDatos: datos })
  await s.comprobar()
  await s.comprobar()
  expect(ejecutar).toHaveBeenCalledOnce()
  expect(s.estado().mkv_av1).toEqual({
    disponible: false,
    motivo: 'no_comprobado',
    recomendado: false
  })
})

it('sin motor de audio se vuelve a intentar la próxima vez', async () => {
  const ejecutar = vi
    .fn()
    .mockRejectedValueOnce({ codigo: 'RUNTIME_NO_DISPONIBLE', mensaje: '' })
    .mockResolvedValue(respuesta('av1_nvenc'))
  const s = new SondeoGraficos({ ejecutar, dirDatos: datos })
  await s.comprobar()
  await s.comprobar()
  expect(s.codificador('mkv_av1')).toBe('av1_nvenc')
})

it('una prueba que no responde no retiene el diálogo y al final se corta', async () => {
  let cortada = false
  const ejecutar = vi.fn(
    (_c: string, _a: Record<string, unknown>, o?: OpcionesEjecucion) =>
      new Promise<Record<string, unknown>>((_, rechazar) =>
        o?.señal?.addEventListener('abort', () => {
          cortada = true
          rechazar({ codigo: 'CANCELADO', mensaje: '' })
        })
      )
  )
  const s = new SondeoGraficos({ ejecutar, dirDatos: datos, esperaMs: 10, plazoMs: 60 })
  await s.comprobar()
  expect(s.estado().mkv_av1.motivo).toBe('no_comprobado')
  await vi.waitFor(() => expect(cortada).toBe(true))
})

it('tras un fallo en un video no se ofrece hasta reiniciar', async () => {
  const s = new SondeoGraficos({ ejecutar: ejecutarCon(respuesta('av1_nvenc')), dirDatos: datos })
  await s.comprobar()
  s.marcarFallo()
  expect(s.codificador('mkv_av1')).toBeNull()
  expect(s.estado().mkv_av1.motivo).toBe('fallo')
})
