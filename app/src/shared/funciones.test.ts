import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { configSchema } from './config'
import {
  aptitud,
  bytesModeloFuncion,
  conRequisitos,
  descargaPrevista,
  espacioNecesario,
  funcionesInstaladas,
  sinFuncion
} from './funciones'
import { bytesTotalesInstalacion, manifiestoSchema } from './manifiesto'

const m = manifiestoSchema.parse(
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL('../../resources/runtime-manifest.json', import.meta.url)),
      'utf8'
    )
  )
)
const NADA = { basico: false, ia: false, funciones: [] }

describe('selección de funciones', () => {
  it('marcar una añade lo que necesita, en orden y sin repetir', () => {
    expect(conRequisitos(['transcribir'])).toEqual(['separar', 'transcribir'])
    expect(conRequisitos(['transcribir', 'sincronizar', 'separar'])).toEqual([
      'separar',
      'sincronizar',
      'transcribir'
    ])
    expect(conRequisitos([])).toEqual([])
  })
  it('desmarcar la separación quita las que dependen de ella', () => {
    expect(sinFuncion(['separar', 'sincronizar', 'transcribir'], 'separar')).toEqual([])
    expect(sinFuncion(['separar', 'sincronizar', 'transcribir'], 'sincronizar')).toEqual([
      'separar',
      'transcribir'
    ])
  })
})

describe('funcionesInstaladas', () => {
  it('una instalación anterior, sin nivel ni funciones guardadas, conserva la separación', () => {
    const c = configSchema.parse({
      instalacion: { estado: 'completa' },
      separacion: { modelos_descargados: ['calidad'] }
    })
    expect(c.instalacion.nivel).toBe('ia')
    expect(funcionesInstaladas(c)).toEqual(['separar'])
  })
  it('solo con el motor básico no hay ninguna, aunque quede un modelo en disco', () => {
    const c = configSchema.parse({
      instalacion: { estado: 'completa', nivel: 'basico' },
      separacion: { modelos_descargados: ['calidad'] },
      funciones: { modelos: ['sincronizar'] }
    })
    expect(funcionesInstaladas(c)).toEqual([])
  })
  it('con el motor sin terminar o dañado no hay ninguna', () => {
    for (const estado of ['pendiente', 'en_curso', 'dañada'])
      expect(
        funcionesInstaladas(
          configSchema.parse({
            instalacion: { estado },
            separacion: { modelos_descargados: ['calidad'] }
          })
        )
      ).toEqual([])
  })
})

describe('descargas', () => {
  it('sin funciones solo se descarga el motor básico, unos 150 MB en Windows', () => {
    const d = descargaPrevista(m, 'win32-x64', 'cuda', [], NADA)
    expect(d).toMatchObject({ ia: 0, modelos: 0 })
    expect(d?.total).toBeGreaterThan(120e6)
    expect(d?.total).toBeLessThan(180e6)
  })
  it('con la separación suma lo mismo que la instalación completa de siempre', () => {
    for (const perfil of ['cpu', 'cuda'] as const)
      expect(descargaPrevista(m, 'win32-x64', perfil, ['separar'], NADA)?.total).toBe(
        bytesTotalesInstalacion(m, 'win32-x64', perfil)
      )
  })
  it('quien ya separa solo descarga el modelo nuevo', () => {
    const d = descargaPrevista(m, 'win32-x64', 'cuda', ['sincronizar'], {
      basico: true,
      ia: true,
      funciones: ['separar']
    })
    expect(d).toEqual({
      basico: 0,
      ia: 0,
      modelos: bytesModeloFuncion(m, 'sincronizar'),
      total: bytesModeloFuncion(m, 'sincronizar')
    })
  })
  it('una plataforma sin manifiesto devuelve null', () => {
    expect(descargaPrevista(m, 'darwin-x64', 'cpu', [], NADA)).toBeNull()
    expect(espacioNecesario(m, 'darwin-x64', 'cpu', [])).toBeNull()
  })
  it('el espacio crece con cada función', () => {
    const e = (f: Parameters<typeof espacioNecesario>[3]) =>
      espacioNecesario(m, 'win32-x64', 'cuda', f) ?? 0
    expect(e([])).toBeLessThan(e(['separar']))
    expect(e(['separar'])).toBe(10e9)
    expect(e(['separar'])).toBeLessThan(e(['sincronizar']))
  })
})

describe('aptitud del equipo', () => {
  const GB = 1024 ** 3
  it.each([
    ['cuda', 32, 'bien', 'bien'],
    ['cpu', 16, 'lento', 'bien'],
    ['mps', 16, 'lento', 'bien'],
    ['cpu', 7.8, 'justo', 'justo'],
    ['cpu', 4, 'no_recomendado', 'no_recomendado'],
    ['cuda', 4, 'no_recomendado', 'no_recomendado']
  ] as const)('%s con %d GB', (perfil, ram, separar, sincronizar) => {
    const equipo = { perfil, ramBytes: ram * GB }
    expect(aptitud('separar', equipo)).toBe(separar)
    expect(aptitud('sincronizar', equipo)).toBe(sincronizar)
  })
})
