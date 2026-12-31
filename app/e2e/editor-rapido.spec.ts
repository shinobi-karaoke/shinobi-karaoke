import { expect, test, type Page } from '@playwright/test'
import { sembrar } from '../src/main/biblioteca/semilla'
import { abrirEditor, idSemilla, lanzar } from './fixtures/editor'
import { leerCancion } from './fixtures/separacion'
import { crearTemporal } from './temporales'

/** Editor más rápido: mover una línea, asignar la que suena y comodín propio de un silencio. */

const ID = idSemilla(50)
interface LineaJson {
  id: string
  tipo: string
  texto: string
  inicio_ms: number | null
  parte?: string
  espera?: string
}
const enDisco = (datos: string): LineaJson[] =>
  (leerCancion(datos, ID).letra.lineas as LineaJson[]).filter((l) => l.tipo === 'linea')
const fila = (v: Page, n: number) => v.getByRole('option', { name: new RegExp(`^Línea ${n},`) })

test('mover, asignar lo que suena y el comodín se guardan y se deshacen', async () => {
  const datos = crearTemporal('editor-rapido')
  await sembrar(datos, { reparto: true })
  const antes = enDisco(datos)
  const app = await lanzar(datos)
  try {
    const v = await app.firstWindow()
    await abrirEditor(v, 'Reparto: dúo con coros')

    // Mover: el texto cambia de puesto y los inicios siguen en orden.
    await fila(v, 1).click()
    await v.keyboard.press('Alt+Shift+ArrowDown')
    await expect(fila(v, 2)).toContainText(antes[0]!.texto)
    await expect
      .poll(() => enDisco(datos).map((l) => l.texto), { timeout: 10_000 })
      .toEqual([antes[1]!.texto, antes[0]!.texto, ...antes.slice(2).map((l) => l.texto)])
    const inicios = enDisco(datos).map((l) => l.inicio_ms!)
    expect(inicios).toEqual([...inicios].sort((a, b) => a - b))
    await v.keyboard.press('Control+z')
    await expect
      .poll(() => enDisco(datos).map((l) => l.texto), { timeout: 10_000 })
      .toEqual(antes.map((l) => l.texto))

    // Al principio no suena nada: lo dice y no asigna.
    await v.keyboard.press('Home')
    await v.keyboard.press('Shift+Digit2')
    await expect(v.getByText('Ninguna línea está sonando ahora.').first()).toBeVisible()

    // Comodín propio antes de la primera línea.
    await fila(v, 1).click()
    await v.getByLabel('Antes de esta línea').selectOption('cuenta')
    await expect.poll(() => enDisco(datos)[0]!.espera, { timeout: 10_000 }).toBe('cuenta')
    await v.getByLabel('Antes de esta línea').selectOption('cancion')
    await expect.poll(() => enDisco(datos)[0]!.espera, { timeout: 10_000 }).toBeUndefined()
  } finally {
    await app.close().catch(() => undefined)
  }
})
