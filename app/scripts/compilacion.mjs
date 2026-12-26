// Datos de compilación (ADR 0020, fase 10 §2): número N, commit y canal. Sin dependencias.
// Solo se leen al compilar (`electron.vite.config.ts`); la app recibe el resultado como constante.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const COMMIT = /^[0-9a-f]{40}$/i

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  }).trim()
}

/** Cuenta los commits del historial de `commit`, por defecto el actual. Falla en un clon superficial. */
export function contar({ cwd, commit = 'HEAD' } = {}) {
  if (git(['rev-parse', '--is-shallow-repository'], cwd) === 'true') {
    throw new Error(
      'El clon es superficial: N saldría mal. Usa fetch-depth: 0 (git fetch --unshallow).'
    )
  }
  return {
    numero: Number(git(['rev-list', '--count', commit], cwd)),
    commit: git(['rev-parse', commit], cwd)
  }
}

/**
 * Valida y devuelve `{ canal, numero, commit }`. `git` (opcional) devuelve el commit actual o
 * lanza; solo se usa en el canal local.
 */
export function datosCompilacion({ env, git: commitGit } = {}) {
  const canal = env?.SHINOBI_COMPILACION_CANAL?.trim() || ''
  if (!canal) {
    let commit = null
    try {
      const c = commitGit ? commitGit() : git(['rev-parse', 'HEAD'])
      commit = COMMIT.test(c) ? c.toLowerCase() : null
    } catch {
      commit = null
    }
    return { canal: 'local', numero: null, commit }
  }
  if (canal !== 'publicada') {
    throw new Error(`SHINOBI_COMPILACION_CANAL no válido: «${canal}» (solo publicada).`)
  }
  const textoNumero = env.SHINOBI_COMPILACION_NUMERO?.trim() ?? ''
  if (!/^[1-9]\d*$/.test(textoNumero)) {
    throw new Error(
      `SHINOBI_COMPILACION_NUMERO debe ser un entero ≥ 1 (recibido «${textoNumero}»).`
    )
  }
  const commit = env.SHINOBI_COMPILACION_COMMIT?.trim() ?? ''
  if (!COMMIT.test(commit)) {
    throw new Error('SHINOBI_COMPILACION_COMMIT debe tener 40 caracteres hexadecimales.')
  }
  return { canal, numero: Number(textoNumero), commit: commit.toLowerCase() }
}

function salida(pares) {
  const archivo = process.env.GITHUB_OUTPUT
  if (!archivo) throw new Error('--salida-github necesita GITHUB_OUTPUT')
  appendFileSync(
    archivo,
    Object.entries(pares)
      .map(
        ([k, v]) => `${k}=${v}
`
      )
      .join('')
  )
}

function principal(argv) {
  const [orden, ...resto] = argv
  const github = resto.includes('--salida-github')
  if (orden === 'contar') {
    const i = resto.indexOf('--commit')
    const { numero, commit } = contar(i < 0 ? {} : { commit: resto[i + 1] })
    if (github) salida({ numero, commit })
    console.log(`${numero} ${commit}`)
    return
  }
  throw new Error('Uso: compilacion.mjs contar [--commit <sha>] [--salida-github]')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    principal(process.argv.slice(2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
