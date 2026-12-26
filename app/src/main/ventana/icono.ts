import { join } from 'node:path'

/**
 * Icono para `BrowserWindow.icon` (ADR 0012, revisión alpha.2). Sin empaquetar, el PNG de `build/`;
 * empaquetada, Windows y macOS usan el icono del ejecutable o del bundle.
 */
export function rutaIcono(empaquetada: boolean, dirApp: string): string | undefined {
  return empaquetada ? undefined : join(dirApp, 'build', 'icon.png')
}
