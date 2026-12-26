export type Git = (args: string[]) => string
export function commitsEquivalentes(commit: string, git: Git): string[]
export function buscarEnsayo(opciones: {
  version: string
  commit: string
  repo: string
  git: Git
  api: (ruta: string) => unknown
}): { sha: string; ejecucion: number }
