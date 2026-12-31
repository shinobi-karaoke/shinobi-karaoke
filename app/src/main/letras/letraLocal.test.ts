import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { MAX_BYTES_LETRA } from '../../shared/letras'
import { buscarLrcJunto, guardarLetraLocal, leerLetraLocal } from './letraLocal'

const LRC = '[00:01.00]Primera línea inventada\n[00:03.00]Segunda línea inventada\n'
let dir: string
let cancion: string
let audio: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'shinobi-lrc-'))
  cancion = join(dir, 'cancion')
  audio = join(dir, 'musica', 'Tema.wav')
  await mkdir(join(dir, 'musica'))
  await writeFile(audio, 'x')
})
afterEach(() => rm(dir, { recursive: true, force: true }))
const junto = (nombre: string): string => join(dir, 'musica', nombre)

it('copia la letra del mismo nombre y la lee aunque el original ya no esté', async () => {
  await writeFile(junto('tema.LRC'), LRC)
  expect(await guardarLetraLocal(audio, cancion)).toBe(true)
  await rm(junto('tema.LRC'))
  expect((await leerLetraLocal(cancion))!.map((l) => l.texto)).toStrictEqual([
    'Primera línea inventada',
    'Segunda línea inventada'
  ])
})

it('admite las codificaciones de la importación', async () => {
  await writeFile(junto('Tema.lrc'), Buffer.from(LRC, 'latin1'))
  expect(await guardarLetraLocal(audio, cancion)).toBe(true)
  expect((await leerLetraLocal(cancion))![0]!.texto).toBe('Primera línea inventada')
})

it('ignora lo que no es una letra: otro nombre, vacío, binario, sin tiempos, enorme o una carpeta', async () => {
  await writeFile(junto('Otro.lrc'), LRC)
  expect(await buscarLrcJunto(audio)).toBeNull()
  for (const malo of ['', 'a\0b', 'solo texto\nsin tiempos', LRC.repeat(MAX_BYTES_LETRA / 40)]) {
    await writeFile(junto('Tema.lrc'), malo)
    expect(await guardarLetraLocal(audio, cancion)).toBe(false)
  }
  await rm(junto('Tema.lrc'))
  await mkdir(junto('Tema.lrc'))
  expect(await guardarLetraLocal(audio, cancion)).toBe(false)
  expect(await leerLetraLocal(cancion)).toBeNull()
})

it('no sigue un enlace que lleva fuera de la carpeta', async (ctx) => {
  await writeFile(join(dir, 'fuera.lrc'), LRC)
  try {
    await symlink(join(dir, 'fuera.lrc'), junto('Tema.lrc'))
  } catch {
    // Windows sin permiso para crear enlaces.
    return ctx.skip()
  }
  expect(await guardarLetraLocal(audio, cancion)).toBe(false)
})
