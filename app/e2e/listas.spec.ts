import { expect, test } from '@playwright/test'
import { sembrar } from '../src/main/biblioteca/semilla'
import { lanzar, preparar } from './fixtures/separacion'
import { salirSinConfirmar } from './salir'

/** Favoritos, una lista propia, su orden y la cola entera; todo sigue al volver a abrir (ADR 0043). */
test('favoritos y listas de reproducción', async () => {
  test.setTimeout(60_000)
  const env = preparar('listas', { segundos: 1, pasos: 2 })
  await sembrar(env.datos)
  let app = await lanzar(env)
  try {
    let v = await app.firstWindow()
    const tarjetas = () =>
      v.getByRole('listitem').locator('article').getByRole('heading', { level: 2 })
    /** El menú se cierra si la página se mueve (al entrar el panel, por ejemplo): se vuelve a abrir. */
    const elegir = (boton: string | RegExp, opcion: string | RegExp) =>
      expect(async () => {
        const items = v.getByRole('menuitem', { name: opcion })
        const o = items.or(v.getByRole('menuitemradio', { name: opcion }))
        if (!(await o.isVisible())) await v.getByRole('button', { name: boton }).click()
        await o.click({ timeout: 1500 })
      }).toPass({ timeout: 15_000 })
    const menuDe = (titulo: string, opcion: string) => elegir(`Más acciones de «${titulo}»`, opcion)
    const abrirLista = (nombre: RegExp) => elegir(/^(Mis listas|Lista: )/, nombre)

    await v.getByRole('article', { name: /^Canción lista,/ }).hover()
    const corazon = v.getByRole('button', { name: 'Favorita: «Canción lista»' })
    await corazon.click()
    await expect(corazon).toHaveAttribute('aria-pressed', 'true')
    await abrirLista(/^Favoritos/)
    await expect(tarjetas()).toHaveText(['Canción lista'])
    await v.getByRole('button', { name: 'Ver todas las canciones' }).click()

    await menuDe('Lista con palabras', 'Añadir a una lista…')
    await v.getByLabel('Nombre de la lista nueva').fill('Fiesta')
    await v.getByRole('button', { name: 'Crear la lista' }).click()
    await menuDe('Canción lista', 'Añadir a una lista…')
    await v.getByRole('dialog').getByRole('button', { name: 'Fiesta' }).click()
    await abrirLista(/^Fiesta/)
    await expect(tarjetas()).toHaveText(['Lista con palabras', 'Canción lista'])
    await menuDe('Canción lista', 'Subir en la lista')
    await expect(tarjetas()).toHaveText(['Canción lista', 'Lista con palabras'])
    await v.mouse.move(0, 0)
    await v.screenshot({ path: test.info().outputPath('lista.png') })

    await v.getByRole('button', { name: 'A la cola', exact: true }).first().click()
    await expect(v.getByRole('heading', { name: 'A continuación (2)' })).toBeVisible()
    await v.getByRole('button', { name: 'Guardar como lista…' }).click()
    await v.getByLabel('Nombre de la lista nueva').fill('Desde la cola')
    await v.screenshot({ path: test.info().outputPath('dialogo.png') })
    await v.getByRole('button', { name: 'Crear la lista' }).click()

    await salirSinConfirmar(app)
    app = await lanzar(env)
    v = await app.firstWindow()
    // La cola que quedó pendiente se ofrece al volver a abrir (ADR 0046).
    await expect(v.getByText('La última vez dejaste 2 canciones en la cola.')).toBeVisible()
    await v.screenshot({ path: test.info().outputPath('recuperar.png') })
    await v.getByRole('button', { name: 'Recuperar la cola' }).click()
    await expect(v.getByRole('heading', { name: 'A continuación (2)' })).toBeVisible()
    await expect(v.getByText(/^La última vez dejaste/)).toHaveCount(0)
    await abrirLista(/^Desde la cola/)
    await expect(tarjetas()).toHaveText(['Canción lista', 'Lista con palabras'])
  } finally {
    await salirSinConfirmar(app)
  }
})
