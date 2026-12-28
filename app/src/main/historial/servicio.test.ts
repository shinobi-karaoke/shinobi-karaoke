import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { registroNulo } from '../registro'
import { ServicioHistorial } from './servicio'

let dir = ''
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'shinobi-historial-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

it('anota, se relee y se borra', async () => {
  const alCambiar = vi.fn()
  const abrir = () =>
    ServicioHistorial.abrir({
      dirBiblioteca: dir,
      registro: registroNulo,
      alCambiar,
      ahora: () => new Date('2026-12-27T20:00:00Z')
    })
  const s = await abrir()
  await Promise.all([s.anotar('a', 'Ana'), s.anotar('b')])
  const fecha = '2026-12-27T20:00:00.000Z'
  const esperado = [
    { cancion: 'a', fecha, canta: 'Ana' },
    { cancion: 'b', fecha }
  ]
  expect((await abrir()).obtener()).toEqual(esperado)
  expect(alCambiar).toHaveBeenLastCalledWith(esperado)
  await s.borrar()
  expect((await abrir()).obtener()).toEqual([])
})
