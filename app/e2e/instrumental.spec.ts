import { expect, test } from '@playwright/test'
import { E } from '../src/renderer/src/vistas/editor/textos'
import { TEXTO } from '../src/renderer/src/vistas/letra/textos'
import { TEXTO_PEGAR } from '../src/renderer/src/vistas/letra/textosPegar'
import {
  cerrar,
  idDe,
  importar,
  lanzar,
  leerCancion,
  preparar,
  tarjeta
} from './fixtures/separacion'

/** Canción que ya es instrumental (ADR 0035): del archivo a la letra y al reproductor sin separar nada. */
test('añadir una pista instrumental, ponerle letra, marcarla como lista y cantar', async () => {
  test.setTimeout(90_000)
  const titulo = 'Pista sin voz'
  const letra = ['Primera línea', 'Segunda línea']
  const env = preparar('instrumental', { segundos: 2, pasos: 4 })
  const app = await lanzar(env, {
    SHINOBI_SILENCIAR_AUDIO: '1',
    SHINOBI_PANTALLA_COMPLETA_SIMULADA: '1',
    SHINOBI_LRCLIB_URL: 'http://127.0.0.1:1'
  })
  try {
    const v = await app.firstWindow()
    await importar(v, titulo, 'Instrumental')

    // De la preparación del audio pasa sola a la letra; el paso 2 consta como hecho.
    await expect(v.getByRole('heading', { level: 1, name: 'Letra' })).toBeVisible({
      timeout: 30_000
    })
    await expect(v.getByText('No hace falta')).toBeVisible()
    const id = idDe(env.datos, titulo)
    expect(leerCancion(env.datos, id)).toMatchObject({
      pistas: null,
      fuente: { instrumental: true },
      pasos: { separacion: { estado: 'completado' } }
    })

    await v.getByRole('button', { name: TEXTO.pegar }).click()
    await v
      .getByRole('textbox', { name: TEXTO_PEGAR.etiquetaArea, exact: true })
      .fill(letra.join('\n'))
    await v.getByRole('button', { name: TEXTO.usar }).click()
    await v.getByRole('button', { name: /^Paso 4, Editor/ }).click()

    // Editor: sin selector de pista ni onda de la voz.
    const sincronizar = v.getByRole('button', { name: /^Sincronizar al ritmo/ })
    await expect(sincronizar).toBeEnabled({ timeout: 20_000 })
    await expect(v.getByRole('radiogroup', { name: E.escuchar })).toHaveCount(0)
    await expect(v.getByText('Forma de onda de la voz', { exact: true })).toHaveCount(0)
    await sincronizar.click()
    await expect(v.getByRole('button', { name: E.syncMarcar })).toBeEnabled({ timeout: 10_000 })
    for (let i = 0; i < letra.length; i++) {
      await v.keyboard.press('Enter')
      await v.waitForTimeout(800)
    }
    await v.keyboard.press('Escape')
    await v.getByRole('button', { name: E.marcarLista }).click()
    await expect(v.getByRole('heading', { level: 1, name: /Biblioteca/ })).toBeVisible()

    // Reproductor: suena sin control de voz guía.
    await tarjeta(v, titulo)
      .getByRole('button', { name: /^Reproducir/ })
      .click()
    const capa = v.getByRole('dialog', { name: `Reproductor de «${titulo}»` })
    await expect(capa.getByText(letra[0]!).first()).toBeVisible({ timeout: 10_000 })
    const area = (await capa.boundingBox())!
    await v.mouse.move(area.x + area.width / 2, area.y + area.height / 2)
    await expect(capa.getByRole('slider', { name: 'Barra de tiempo' })).toBeVisible()
    await expect(capa.getByRole('slider', { name: /voz/i })).toHaveCount(0)
    await expect(capa.getByRole('alert')).toHaveCount(0)
  } finally {
    await cerrar(app)
  }
})
