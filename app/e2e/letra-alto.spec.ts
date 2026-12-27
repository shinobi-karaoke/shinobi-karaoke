import { expect, test, type Page } from '@playwright/test'
import { sembrar } from '../src/main/biblioteca/semilla'
import { lanzar, preparar } from './fixtures/separacion'
import { salirSinConfirmar } from './salir'

/** Lo que baja el botón principal del borde de la ventana (negativo: cabe) y si la vista se desplaza. */
const sobra = (v: Page, boton: string) =>
  v.evaluate((nombre) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent === nombre)!
    return Math.round(b.getBoundingClientRect().bottom - innerHeight)
  }, boton)

/** El cuadro de letra crece con la ventana sin sacar de ella los botones (ux/05, 2026-12-27). */
test('los botones de debajo de la letra siempre caben en la ventana', async () => {
  const env = preparar('letra-alto', { segundos: 1, pasos: 2 })
  await sembrar(env.datos)
  const app = await lanzar(env)
  try {
    const v = await app.firstWindow()
    await v.getByRole('button', { name: 'Editar «Canción lista»' }).click()
    await v
      .getByRole('navigation')
      .getByRole('button', { name: /^Paso \d, Letra/ })
      .click()
    const area = v.locator('textarea')
    await expect(area).toBeVisible()
    const altos: number[] = []
    for (const alto of [760, 1000]) {
      await app.evaluate(({ BrowserWindow }, h) => {
        BrowserWindow.getAllWindows()[0]!.setContentSize(1280, h)
      }, alto)
      await expect.poll(() => v.evaluate(() => innerHeight)).toBe(alto)
      await expect.poll(() => sobra(v, 'Ir al editor')).toBeLessThan(0)
      altos.push((await area.boundingBox())!.height)
      await v.screenshot({ path: test.info().outputPath(`${alto}.png`) })
    }
    expect(altos[1]! - altos[0]!).toBeGreaterThan(200)
  } finally {
    await salirSinConfirmar(app)
  }
})
