import { expect, test } from '@playwright/test'
import { AJT } from '../src/renderer/src/vistas/ajustes/textos'
import { EST } from '../src/renderer/src/vistas/estilos/textos'
import { conTemas, leerCatalogo, TEMA_NEON, TEMA_SOL } from './fixtures/temas'

/** Vista Estilos (spec 11, EST-1 a EST-5) en Electron real, con la semilla de temas de 0168. */
const estiloDe = (datos: string, id: string): unknown =>
  leerCatalogo(datos).temas.find((t: { id: string }) => t.id === id)?.estilo

test.describe('Estilos', () => {
  test.describe.configure({ timeout: 90_000 })

  test('editar un tema con la letra de ejemplo, guardarlo con su impacto y crear otro (EST-1, EST-2)', async () => {
    await conTemas('estilos', async (v, datos) => {
      await v.getByRole('button', { name: EST.titulo, exact: true }).click()
      await expect(v.getByRole('heading', { level: 1, name: EST.titulo })).toBeVisible()
      await v.getByRole('button', { name: /^Neón/ }).click()
      await expect(v.getByRole('heading', { level: 2, name: 'Neón' })).toBeVisible()
      await v.getByRole('radio', { name: EST.duo }).click()

      // La página no se desplaza en horizontal (EST-6).
      expect(
        await v.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      ).toBeLessThanOrEqual(0)

      const antes = estiloDe(datos, TEMA_NEON)
      const guardar = v.getByRole('button', { name: 'Guardar en el tema…' })
      await expect(guardar).toHaveAttribute('aria-disabled', 'true')
      await v.getByRole('slider').first().press('ArrowRight')
      await v.getByRole('button', { name: EST.deshacer }).click()
      await expect(guardar).toHaveAttribute('aria-disabled', 'true')
      await v.getByRole('button', { name: EST.rehacer }).click()

      // Con cambios sin guardar, salir pregunta (EST-3).
      await v.getByRole('button', { name: EST.volver, exact: true }).last().click()
      await v.getByRole('button', { name: 'Seguir editando' }).click()
      expect(estiloDe(datos, TEMA_NEON)).toEqual(antes)

      await guardar.click()
      await v.getByRole('dialog').getByRole('button', { name: 'Guardar en «Neón»' }).click()
      await expect(v.getByRole('dialog')).toHaveCount(0)
      await expect(guardar).toHaveAttribute('aria-disabled', 'true')
      expect(estiloDe(datos, TEMA_NEON)).not.toEqual(antes)

      await v.getByRole('button', { name: EST.nuevo }).click()
      await v.getByRole('dialog').getByRole('textbox').fill('Tema de prueba')
      await v.getByRole('dialog').getByRole('textbox').press('Enter')
      await expect(v.getByRole('heading', { level: 2, name: 'Tema de prueba' })).toBeVisible()
      expect(leerCatalogo(datos).temas.map((t: { nombre: string }) => t.nombre)).toContain(
        'Tema de prueba'
      )
    })
  })

  test('Ajustes › Temas › «Editar aspecto» abre ese tema', async () => {
    await conTemas('estilos-ajustes', async (v, datos) => {
      const sol = leerCatalogo(datos).temas.find((t: { id: string }) => t.id === TEMA_SOL).nombre
      await v.getByRole('button', { name: 'Ajustes', exact: true }).click()
      // Se trae a la vista antes de abrirlo: el menú se cierra al desplazar la página.
      const mas = v.getByRole('button', { name: AJT.menu.etiqueta(sol) })
      await mas.scrollIntoViewIfNeeded()
      await mas.click()
      await v.getByRole('menuitem', { name: AJT.menu.aspecto }).click()
      await expect(v.getByRole('heading', { level: 2, name: sol })).toBeVisible()
    })
  })
})
