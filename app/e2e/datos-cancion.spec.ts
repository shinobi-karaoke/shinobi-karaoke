import { expect, test } from '@playwright/test'
import { conTemas } from './fixtures/temas'

/** Invitados, género y etiquetas de punta a punta (ADR 0039). */
test('editar los datos de una canción, verlos en la tarjeta, buscarlos, filtrarlos y agrupar', async () => {
  test.setTimeout(90_000)
  await conTemas('datos-cancion', async (v) => {
    const tarjetas = v.getByRole('article')
    const total = await tarjetas.count()
    await v
      .getByRole('button', { name: /^Más acciones de «/ })
      .first()
      .click()
    await v.getByRole('menuitem', { name: 'Editar datos' }).click()
    const d = v.getByRole('dialog', { name: 'Editar datos' })
    await d.getByLabel('Artista', { exact: true }).fill('Luna Inventada ft. Sol')
    await d.getByRole('button', { name: 'Separar invitados' }).click()
    await d.getByLabel('Año (opcional)').fill('1999')
    await d.getByLabel('Género (opcional)').fill('Balada')
    await d.getByLabel('Etiquetas (opcional)').fill('fiesta')
    await d.getByLabel('Etiquetas (opcional)').press('Enter')
    if (process.env.SHINOBI_CAPTURAS_SALA) {
      await v.screenshot({ path: `${process.env.SHINOBI_CAPTURAS_SALA}/datos.png` })
    }
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(d).toHaveCount(0)
    await expect(v.getByText(/^Luna Inventada ft\. Sol/)).toBeVisible()

    await v.getByRole('searchbox').fill('balada 1999')
    await expect(tarjetas).toHaveCount(1)
    await v.getByRole('searchbox').fill('')
    await expect(tarjetas).toHaveCount(total)
    await v.getByRole('button', { name: /Etiqueta/ }).click()
    await v
      .getByRole('menuitemradio', { name: 'fiesta' })
      .or(v.getByRole('menuitem', { name: 'fiesta' }))
      .click()
    await expect(tarjetas).toHaveCount(1)
    await v.getByRole('button', { name: /^Agrupar por/ }).click()
    await v.getByText('Género', { exact: true }).click()
    await expect(v.getByRole('heading', { name: /Balada/ })).toBeVisible()
    if (process.env.SHINOBI_CAPTURAS_SALA) {
      await v.screenshot({ path: `${process.env.SHINOBI_CAPTURAS_SALA}/grupo.png` })
    }
  })
})
