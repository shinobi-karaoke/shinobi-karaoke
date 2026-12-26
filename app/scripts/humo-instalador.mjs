// Arranca la app instalada con su ruta de datos real, como la primera vez (lo usa la prueba de NSIS).
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { lanzarPaquete } from '../e2e-paquete/lanzar.ts'

const bin = process.env.SHINOBI_PAQUETE_BIN
assert(bin, 'Define SHINOBI_PAQUETE_BIN')

// Sin datos explícitos, el lanzador elimina SHINOBI_DATOS del entorno heredado.
const app = await lanzarPaquete({ bin })
try {
  await expect(
    app.pagina.getByRole('heading', { name: 'Hola. Vamos a preparar tu estudio de karaoke.' })
  ).toBeVisible()
} finally {
  await app.cerrar()
}
