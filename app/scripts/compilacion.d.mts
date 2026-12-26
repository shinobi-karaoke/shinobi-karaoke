export interface DatosCompilacion {
  canal: 'publicada' | 'local'
  numero: number | null
  commit: string | null
}

export function contar(opciones?: { cwd?: string; commit?: string }): {
  numero: number
  commit: string
}
export function datosCompilacion(opciones?: {
  env?: Record<string, string | undefined>
  git?: () => string
}): DatosCompilacion
