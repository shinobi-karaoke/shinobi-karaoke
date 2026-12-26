// Busca el ensayo cuyos instaladores publica una etiqueta (ADR 0034). Sin dependencias.
//
// El ensayo se hace en `develop` y la etiqueta va sobre `main`, en el commit de fusión: son commits
// distintos con los mismos archivos. Por eso valen el commit de la etiqueta y sus padres, pero solo si
// su árbol de git es idéntico.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** Sistemas cuyos instaladores debe traer el ensayo. */
const SISTEMAS = ['macos', 'windows']

/** Commits con los mismos archivos que `commit`: él mismo y los padres con el árbol idéntico. */
export function commitsEquivalentes(commit, git) {
  const arbol = (c) => git(['rev-parse', `${c}^{tree}`])
  const [propio, ...padres] = git(['rev-list', '--parents', '-n', '1', commit]).split(' ')
  const esperado = arbol(propio)
  return [propio, ...padres.filter((padre) => arbol(padre) === esperado)]
}

/**
 * Último ensayo en verde de `develop` con esos archivos y con sus instaladores disponibles. `api`
 * recibe una ruta de la API de GitHub y devuelve el JSON. Lanza si no hay ninguno que sirva.
 */
export function buscarEnsayo({ version, commit, repo, git, api }) {
  const candidatos = commitsEquivalentes(commit, git)
  let caducado = false
  for (const sha of candidatos) {
    const { workflow_runs: ejecuciones } = api(
      `repos/${repo}/actions/workflows/empaquetado.yml/runs?event=workflow_dispatch&branch=develop&status=success&head_sha=${sha}&per_page=20`
    )
    for (const { id } of ejecuciones) {
      const { artifacts } = api(`repos/${repo}/actions/runs/${id}/artifacts?per_page=100`)
      const vigentes = new Set(artifacts.filter((a) => !a.expired).map((a) => a.name))
      const prefijo = `shinobi-karaoke-${version}-${sha.slice(0, 7)}`
      if (SISTEMAS.every((so) => vigentes.has(`${prefijo}-${so}`))) return { sha, ejecucion: id }
      caducado = true
    }
  }
  throw new Error(
    caducado
      ? 'El ensayo de este código ya no guarda sus instaladores: repítelo en develop y relanza esta ejecución.'
      : 'No hay un ensayo en verde de develop con este mismo código: ensaya antes de etiquetar.'
  )
}

function principal(argv) {
  const version = argv[argv.indexOf('--version') + 1]
  if (!argv.includes('--version') || !version) throw new Error('Falta --version')
  const repo = process.env.GITHUB_REPOSITORY
  const salida = process.env.GITHUB_OUTPUT
  if (!repo || !salida) throw new Error('Faltan GITHUB_REPOSITORY o GITHUB_OUTPUT')
  const ejecutar = (comando, args) => execFileSync(comando, args, { encoding: 'utf8' }).trim()
  const { sha, ejecucion } = buscarEnsayo({
    version,
    commit: 'HEAD',
    repo,
    git: (args) => ejecutar('git', args),
    api: (ruta) => JSON.parse(ejecutar('gh', ['api', ruta]))
  })
  appendFileSync(salida, `sha=${sha}\nejecucion=${ejecucion}\n`)
  console.log(`Ensayo ${ejecucion}, commit ${sha}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    principal(process.argv.slice(2))
  } catch (error) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}
