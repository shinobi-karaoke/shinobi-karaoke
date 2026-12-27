import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ID_FAVORITOS } from '../../shared/listas'
import { registroNulo } from '../registro'
import { ServicioListas } from './servicio'

let dir = ''
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'shinobi-listas-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))
const abrir = (alCambiar = vi.fn()) =>
  ServicioListas.abrir({ dirBiblioteca: dir, registro: registroNulo, alCambiar })
const ruta = () => join(dir, 'listas.json')

describe('ServicioListas', () => {
  it('guarda en orden lo pedido a la vez, avisa y se relee', async () => {
    const aviso = vi.fn()
    const s = await abrir(aviso)
    expect(await readdir(dir)).toEqual([])
    await Promise.all([
      s.cambiar({ tipo: 'agregar', id: ID_FAVORITOS, canciones: ['a'] }),
      s.cambiar({ tipo: 'agregar', id: ID_FAVORITOS, canciones: ['b'] }),
      s.cambiar({ tipo: 'crear', nombre: 'Fiesta', canciones: ['b'] })
    ])
    expect(aviso).toHaveBeenCalledTimes(3)
    const otra = await abrir()
    expect(otra.obtener()).toEqual(s.obtener())
    expect(otra.obtener().map((l) => [l.nombre, l.canciones])).toEqual([
      ['Favoritos', ['a', 'b']],
      ['Fiesta', ['b']]
    ])
  })
  it('una operación rechazada no impide la siguiente', async () => {
    const s = await abrir()
    const repetida = s.cambiar({ tipo: 'crear', nombre: 'Favoritos', canciones: [] })
    const buena = s.cambiar({ tipo: 'crear', nombre: 'Fiesta', canciones: [] })
    await expect(repetida).rejects.toThrow()
    expect(await buena).toHaveLength(2)
  })
  it('aparta un archivo ilegible', async () => {
    await writeFile(ruta(), '{roto')
    const s = await abrir()
    expect(s.obtener()).toHaveLength(1)
    expect(await readFile(`${ruta()}.danado`, 'utf8')).toBe('{roto')
  })
  it('no escribe sobre un esquema más nuevo', async () => {
    const nuevo = JSON.stringify({ esquema: 2, listas: [] })
    await writeFile(ruta(), nuevo)
    const s = await abrir()
    await expect(
      s.cambiar({ tipo: 'agregar', id: ID_FAVORITOS, canciones: ['a'] })
    ).rejects.toThrow()
    expect(await readFile(ruta(), 'utf8')).toBe(nuevo)
  })
})
