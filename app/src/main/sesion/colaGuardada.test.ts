import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { EntradaIpc } from '../../shared/sesion'
import { registroNulo } from '../registro'
import { ColaGuardada } from './colaGuardada'

let dir = ''
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'shinobi-cola-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))
const abrir = () => ColaGuardada.abrir(dir, registroNulo)
const e = (cancionId: string, canta?: string) => ({ cancionId, canta }) as EntradaIpc
const quedan = (n: number) =>
  vi.waitFor(async () => expect((await abrir()).cuantas()).toBe(n), { timeout: 3000 })

it('lo pendiente se ofrece la vez siguiente y vuelve con quien canta', async () => {
  const primera = await abrir()
  expect(primera.cuantas()).toBe(0)
  primera.guardar([])
  primera.guardar([e('a', 'Ana'), e('b'), e('c')])
  await quedan(3)
  const segunda = await abrir()
  // La cola vacía del arranque no la borra.
  segunda.guardar([])
  expect(segunda.cuantas()).toBe(3)
  const agregar = vi.fn((id: string) =>
    id === 'b' ? Promise.reject(new Error()) : Promise.resolve()
  )
  expect(await segunda.recuperar(agregar)).toBe(2)
  expect(agregar.mock.calls).toEqual([
    ['a', 'Ana'],
    ['b', undefined],
    ['c', undefined]
  ])
  expect(segunda.cuantas()).toBe(0)
})

it('se descarta, o la sustituye una cola nueva; vaciarla no deja nada', async () => {
  const s = await abrir()
  s.guardar([e('a')])
  await quedan(1)
  const otra = await abrir()
  otra.guardar([e('b'), e('c')])
  expect(otra.cuantas()).toBe(0)
  await quedan(2)
  otra.guardar([])
  await quedan(0)
  otra.guardar([e('a')])
  await quedan(1)
  ;(await abrir()).descartar()
  await quedan(0)
})
