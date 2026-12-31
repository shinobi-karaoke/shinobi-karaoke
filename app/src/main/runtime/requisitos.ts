import { join } from 'node:path'

/** Órdenes y listas de uv compartidas por el gestor y el instalador de funciones (ADR 0009, 0014 y 0047). */

const nombreDe = (linea: string): string | null =>
  /^([A-Za-z0-9][A-Za-z0-9._-]*)==/
    .exec(linea)?.[1]
    ?.toLowerCase()
    .replace(/[-_.]+/g, '-') ?? null

/**
 * Requisitos completos sin los paquetes del motor básico: solo lo que añade la IA. Así, añadir una
 * función no toca lo que ya está en uso ni devuelve yt-dlp a una versión anterior (ADR 0047 §4).
 * Conserva índices, marcadores y huellas tal cual.
 */
export function requisitosDeIa(completo: string, basico: string): string {
  const yaEstan = new Set(
    basico
      .split(/\r?\n/)
      .map(nombreDe)
      .filter((n): n is string => n !== null)
  )
  let omitir = false
  return completo
    .split(/\r?\n/)
    .filter((linea) => {
      const nombre = nombreDe(linea)
      if (nombre !== null) omitir = yaEstan.has(nombre)
      // Una línea sin sangrar que no es un paquete (índices, comentarios) nunca se omite.
      else if (linea === '' || /^\S/.test(linea)) omitir = false
      return !omitir
    })
    .join('\n')
}

export function argumentosInstalar(o: {
  python: string
  rutaCodigoWorker: string
  requisitos: string
  /** Lista parcial: sus dependencias ya están instaladas o van en la misma lista. */
  sinDependencias?: boolean
}): string[] {
  return [
    'pip',
    'install',
    '--python',
    o.python,
    '--require-hashes',
    ...(o.sinDependencias ? ['--no-deps'] : []),
    '--excludes',
    join(o.rutaCodigoWorker, 'requisitos', 'exclusiones.txt'),
    '--index-strategy',
    'unsafe-best-match',
    '-r',
    o.requisitos
  ]
}

const COMPROBAR_SIN_DIFFQ = [
  'from importlib.metadata import distributions',
  'from importlib.util import find_spec',
  'nombres = {(d.metadata.get("Name") or "").lower().replace("_", "-").replace(".", "-") for d in distributions()}',
  'if nombres & {"diffq", "diffq-fixed"} or find_spec("diffq") is not None:',
  '    raise SystemExit("El entorno todavía contiene DiffQ")'
].join('\n')

export function argumentosComprobar(python: string): string[] {
  return [
    'run',
    '--offline',
    '--no-project',
    '--no-python-downloads',
    '--python',
    python,
    '--',
    python,
    '-I',
    '-c',
    COMPROBAR_SIN_DIFFQ
  ]
}
