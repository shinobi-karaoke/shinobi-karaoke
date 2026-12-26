import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { contar, datosCompilacion } from './compilacion.mjs'

const SHA = '9e07c55' + 'a'.repeat(33)
const temporales: string[] = []

function tieneGit(): boolean {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

afterEach(() => {
  for (const t of temporales.splice(0)) rmSync(t, { recursive: true, force: true })
})

describe('datosCompilacion', () => {
  it('acepta publicada con número y commit válidos', () => {
    const env = {
      SHINOBI_COMPILACION_CANAL: 'publicada',
      SHINOBI_COMPILACION_NUMERO: '1234',
      SHINOBI_COMPILACION_COMMIT: SHA
    }
    expect(datosCompilacion({ env })).toEqual({ canal: 'publicada', numero: 1234, commit: SHA })
  })

  it('falla si falta un dato, el commit no es válido o el canal es otro', () => {
    const base = {
      SHINOBI_COMPILACION_CANAL: 'publicada',
      SHINOBI_COMPILACION_NUMERO: '5',
      SHINOBI_COMPILACION_COMMIT: SHA
    }
    expect(() => datosCompilacion({ env: { ...base, SHINOBI_COMPILACION_NUMERO: '' } })).toThrow()
    expect(() => datosCompilacion({ env: { ...base, SHINOBI_COMPILACION_NUMERO: '0' } })).toThrow()
    expect(() => datosCompilacion({ env: { ...base, SHINOBI_COMPILACION_COMMIT: '' } })).toThrow()
    expect(() =>
      datosCompilacion({ env: { ...base, SHINOBI_COMPILACION_COMMIT: '9e07c55' } })
    ).toThrow()
    expect(() =>
      datosCompilacion({ env: { ...base, SHINOBI_COMPILACION_CANAL: 'desarrollo' } })
    ).toThrow()
  })

  it('sin canal es local, con el commit de git si responde', () => {
    expect(datosCompilacion({ env: {}, git: () => SHA })).toEqual({
      canal: 'local',
      numero: null,
      commit: SHA
    })
    expect(
      datosCompilacion({
        env: {},
        git: () => {
          throw new Error('sin git')
        }
      })
    ).toEqual({ canal: 'local', numero: null, commit: null })
  })
})

describe.skipIf(!tieneGit())('contar', () => {
  function git(cwd: string, ...args: string[]): void {
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
      cwd,
      stdio: 'ignore'
    })
  }

  it('cuenta los commits y falla en un clon superficial', () => {
    const raiz = mkdtempSync(join(tmpdir(), 'compilacion-'))
    temporales.push(raiz)
    const origen = join(raiz, 'origen')
    execFileSync('git', ['init', '-q', origen])
    for (const n of [1, 2]) {
      writeFileSync(join(origen, 'a.txt'), String(n))
      git(origen, 'add', '.')
      git(origen, 'commit', '-q', '-m', String(n))
    }
    const completo = contar({ cwd: origen })
    expect(completo.numero).toBe(2)
    expect(completo.commit).toMatch(/^[0-9a-f]{40}$/)
    expect(contar({ cwd: origen, commit: 'HEAD~1' }).numero).toBe(1)

    const superficial = join(raiz, 'superficial')
    execFileSync('git', ['clone', '-q', '--depth', '1', pathToFileURL(origen).href, superficial], {
      stdio: 'ignore'
    })
    expect(() => contar({ cwd: superficial })).toThrow(/superficial/)
  })
})
