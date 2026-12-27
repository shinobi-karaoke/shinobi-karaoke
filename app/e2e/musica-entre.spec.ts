import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { sembrar } from '../src/main/biblioteca/semilla'
import type { ApiShinobi } from '../src/shared/ipc'
import { lanzar, leerConfig, preparar } from './fixtures/separacion'
import { salirSinConfirmar } from './salir'

const PANTALLAS = JSON.stringify([
  { id: 1, label: 'Principal', bounds: { x: 0, y: 0, width: 1920, height: 1080 } },
  { id: 2, label: 'Escenario', bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
])

/** Suena en espera, calla al cantar, vuelve al terminar, y lo cantado queda en el historial. */
test('música entre canciones e historial, con dos ventanas', async () => {
  test.setTimeout(60_000)
  const env = preparar('musica-entre', { segundos: 1, pasos: 2 })
  await sembrar(env.datos)
  const config = leerConfig(env.datos)
  writeFileSync(
    join(env.datos, 'config.json'),
    JSON.stringify({ ...config, reproductor: { ...config.reproductor, transicion_s: 2 } })
  )
  const app = await lanzar(env, {
    SHINOBI_PANTALLAS_SIMULADAS: PANTALLAS,
    SHINOBI_PANTALLA_COMPLETA_SIMULADA: '1'
  })
  try {
    const v = await app.firstWindow()
    await v.getByRole('button', { name: /^Mostrar la cola/ }).click()
    await v.getByRole('button', { name: 'Música entre canciones…' }).click()
    await v.getByLabel('O una sola canción').fill('con palabras')
    await v.screenshot({ path: test.info().outputPath('dialogo-musica.png') })
    await v
      .getByRole('dialog')
      .getByRole('button', { name: /^Lista con palabras/ })
      .click()
    await expect(
      v.getByRole('button', { name: 'Entre canciones: Lista con palabras' })
    ).toBeVisible()

    // Sin nada en la cola: la otra pantalla queda en espera, con música.
    const nueva = app.waitForEvent('window')
    await v.evaluate(() =>
      (window as unknown as { shinobi: ApiShinobi }).shinobi.sesion.abrir({
        pantallaId: 2,
        pantallaCompleta: false,
        inicio: { tipo: 'cola' }
      })
    )
    const escenario = await nueva
    const musica = escenario.getByTestId('musica-entre')
    const suena = () => musica.evaluate((a: HTMLAudioElement) => !a.paused && a.volume > 0.1)
    await expect.poll(suena).toBe(true)
    await expect
      .poll(() => musica.evaluate((a: HTMLAudioElement) => a.currentTime))
      .toBeGreaterThan(0.2)

    await v.getByRole('button', { name: 'Agregar «Canción lista» al final de la cola' }).click()
    await v
      .getByRole('button', { name: /^(Iniciar|Empezar)/ })
      .first()
      .click()
    await expect.poll(() => musica.evaluate((a: HTMLAudioElement) => a.paused)).toBe(true)

    // La canción se da por terminada desde su ventana, como haría el motor.
    const { sesion, activa } = await v.evaluate(() =>
      (window as unknown as { shinobi: ApiShinobi }).shinobi.sesion.estado()
    )
    await escenario.evaluate(
      ([sesionId, entradaId]) =>
        (
          window as unknown as {
            shinobiReproductor: { sesion: { informar(i: unknown): Promise<unknown> } }
          }
        ).shinobiReproductor.sesion.informar({ tipo: 'fin', sesionId, entradaId }),
      [sesion!.sesionId, activa!.entradaId]
    )
    await expect.poll(suena).toBe(true)

    // El menú se cierra si la página se mueve: se vuelve a abrir.
    await expect(async () => {
      const opcion = v
        .getByRole('menuitemradio', { name: 'Cantadas hace poco' })
        .or(v.getByRole('menuitem', { name: 'Cantadas hace poco' }))
      if (!(await opcion.isVisible())) await v.getByRole('button', { name: 'Mis listas' }).click()
      await opcion.click({ timeout: 1500 })
    }).toPass({ timeout: 15_000 })
    await expect(v.getByText('Cantada hoy')).toBeVisible()
    await v.screenshot({ path: test.info().outputPath('historial.png') })
  } finally {
    await salirSinConfirmar(app)
  }
})
