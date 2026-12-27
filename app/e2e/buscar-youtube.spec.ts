import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { BUSCAR, TIPO } from '../src/renderer/src/vistas/anadir/textos'
import { cerrar, lanzar, leerConfig, preparar } from './fixtures/separacion'
import { crearTemporal } from './temporales'

/** «Buscar en YouTube» (propuesta 050) con el worker real y el doble de yt-dlp, sin red. */
test('buscar, ver los resultados, elegir uno y seguir como con un enlace', async () => {
  test.setTimeout(90_000)
  const env = preparar('buscar-yt', { segundos: 2, pasos: 4 })
  const falsos = crearTemporal('buscar-yt-falsos')
  cpSync(join(process.cwd(), 'e2e', 'fixtures', 'youtube'), falsos, { recursive: true })
  const config = leerConfig(env.datos)
  config.aviso_youtube_aceptado = new Date().toISOString()
  writeFileSync(join(env.datos, 'config.json'), JSON.stringify(config))
  const app = await lanzar(env, { SHINOBI_YTDLP_FALSO: falsos })
  const enviado = (): string[] =>
    readFileSync(join(falsos, 'busqueda.log'), 'utf8').trim().split(/\r?\n/)
  try {
    const v = await app.firstWindow()
    await v.getByRole('button', { name: 'Añadir canción' }).first().click()
    await v.getByRole('radio', { name: 'Con voz' }).check()
    await v.getByRole('radio', { name: BUSCAR.origen }).click()
    const campo = v.getByLabel(BUSCAR.etiqueta)
    await expect(campo).toBeFocused()
    const casilla = v.getByRole('checkbox', { name: BUSCAR.karaoke })
    await expect(casilla).not.toBeChecked()

    // Sin resultados: lo dice.
    await campo.fill('luna de papel')
    await campo.press('Enter')
    await expect(v.getByText(BUSCAR.nada)).toBeVisible({ timeout: 20_000 })

    // «Instrumental» marca la casilla y la búsqueda lleva «karaoke».
    writeFileSync(
      join(falsos, 'busqueda.json'),
      JSON.stringify({
        entries: [
          {
            id: 'Normal_0001',
            title: 'Luna de papel (Karaoke)',
            channel: 'Canal inventado',
            duration: 185
          },
          {
            id: 'Normal_0002',
            title: 'Luna de papel en vivo',
            channel: 'Otro canal',
            duration: 240
          }
        ]
      })
    )
    await v.getByRole('radio', { name: 'Instrumental' }).check()
    await expect(casilla).toBeChecked()
    await v.getByRole('button', { name: BUSCAR.buscar, exact: true }).click()
    const lista = v.getByRole('list', { name: BUSCAR.resultados })
    await expect(lista.getByRole('button')).toHaveCount(2, { timeout: 20_000 })
    expect(enviado()).toEqual(['luna de papel', 'luna de papel karaoke'])
    await expect(v.getByRole('button', { name: TIPO.siguiente })).toBeDisabled()
    await v.screenshot({ path: test.info().outputPath('resultados.png') })

    await lista.getByRole('button', { name: /Karaoke/ }).click()
    await expect(v.getByRole('button', { name: TIPO.siguiente })).toBeEnabled({ timeout: 20_000 })

    // «Cambiar» vuelve a los resultados.
    await v.getByRole('button', { name: TIPO.cambiar }).click()
    await expect(lista.getByRole('button')).toHaveCount(2)
    await expect(campo).toHaveValue('luna de papel')
  } finally {
    await cerrar(app)
  }
})
