import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { sembrar } from '../src/main/biblioteca/semilla'
import { lanzar, leerConfig, preparar } from './fixtures/separacion'
import { salirSinConfirmar } from './salir'
import { crearTemporal } from './temporales'

/** Pedir un karaoke de YouTube desde el celular (ADR 0038): se descarga y entra solo en la cola. */
test('un invitado busca un karaoke en YouTube, lo pide y acaba en la cola con su nombre', async () => {
  test.setTimeout(90_000)
  const env = preparar('sala-yt', { segundos: 2, pasos: 4 })
  // Con la biblioteca vacía no hay cola que abrir.
  await sembrar(env.datos)
  const falsos = crearTemporal('sala-yt-falsos')
  cpSync(join(process.cwd(), 'e2e', 'fixtures', 'youtube'), falsos, { recursive: true })
  const ficha = join(falsos, 'Normal_0001.json')
  const titulo = 'Tema inventado (Karaoke)'
  writeFileSync(
    ficha,
    JSON.stringify({ ...JSON.parse(readFileSync(ficha, 'utf8')), title: titulo, duration: 12 })
  )
  const entrada = (id: string, duration: number) => ({
    id,
    title: titulo,
    channel: 'Canal inventado',
    duration
  })
  writeFileSync(
    join(falsos, 'busqueda.json'),
    JSON.stringify({ entries: [entrada('Normal_0001', 12), entrada('Normal_0002', 7200)] })
  )
  const config = leerConfig(env.datos)
  config.aviso_youtube_aceptado = new Date().toISOString()
  config.sala = { youtube: true, videos: 'descargar' }
  writeFileSync(join(env.datos, 'config.json'), JSON.stringify(config))
  const app = await lanzar(env, {
    SHINOBI_YTDLP_FALSO: falsos,
    SHINOBI_SILENCIAR_AUDIO: '1',
    SHINOBI_SALA_HOST: '127.0.0.1',
    SHINOBI_LRCLIB_URL: 'http://127.0.0.1:1'
  })
  try {
    const v = await app.firstWindow()
    await v.locator('[data-boton-cola]').click()
    await v.getByRole('button', { name: 'Pedir desde el celular…' }).click()
    const dialogo = v.getByRole('dialog')
    await dialogo.getByRole('button', { name: 'Abrir la sala' }).click()
    const permiso = dialogo.getByLabel('También karaokes de YouTube')
    await expect(permiso).toBeChecked()
    const enlace = (await dialogo.locator('[data-qr]').getAttribute('data-qr'))!
    const nueva = app.waitForEvent('window')
    await app.evaluate(({ BrowserWindow }, url) => {
      const c = new BrowserWindow({
        width: 390,
        height: 760,
        useContentSize: true,
        webPreferences: { partition: 'celular', sandbox: true }
      })
      void c.loadURL(url)
    }, enlace)
    const celular = await nueva
    await celular.getByLabel('Tu nombre').fill('Ana')
    await celular.getByRole('button', { name: 'Entrar', exact: true }).click()
    await celular.getByRole('button', { name: 'YouTube' }).click()
    await celular.getByLabel('Canción o artista').fill('inventado')
    await celular.getByRole('button', { name: 'Buscar', exact: true }).click()
    // El de dos horas no se ofrece.
    const pedir = celular.getByRole('button', { name: `Pedir «${titulo}»` })
    await expect(pedir).toHaveCount(1, { timeout: 20_000 })
    expect(readFileSync(join(falsos, 'busqueda.log'), 'utf8').trim()).toBe('inventado karaoke')
    await celular.screenshot({ path: test.info().outputPath('celular-youtube.png') })
    await pedir.click()
    await expect(celular.getByRole('status')).toContainText('Entrará en la cola al terminar')
    await celular.getByRole('button', { name: /^Cola/ }).click()
    await celular.screenshot({ path: test.info().outputPath('celular-descargando.png') })
    await v.screenshot({ path: test.info().outputPath('dialogo.png') })
    await expect(celular.getByText('Canta: Ana')).toBeVisible({ timeout: 60_000 })
    // La semilla trae una canción con el archivo dañado: se salta.
    const biblioteca = join(env.datos, 'biblioteca')
    const canciones = readdirSync(biblioteca).flatMap((id) => {
      try {
        return [JSON.parse(readFileSync(join(biblioteca, id, 'cancion.json'), 'utf8'))]
      } catch {
        return []
      }
    })
    expect(canciones.find((c) => c.metadatos.titulo === titulo)).toMatchObject({
      estado: 'lista',
      fuente: { instrumental: true, tal_cual: true }
    })

    // Apagado, desaparece del celular.
    await dialogo.getByLabel('Solo mis canciones listas').click()
    await expect(celular.getByRole('button', { name: 'YouTube' })).toHaveCount(0)
    // La cola de preparación no se queda esperando al karaoke en video.
    const tanda = await v.evaluate(() =>
      (
        window as unknown as { shinobi: { preparacion: { tanda(): Promise<unknown> } } }
      ).shinobi.preparacion.tanda()
    )
    expect(tanda).toMatchObject({ canciones: [{ resultado: 'lista' }] })
  } finally {
    await salirSinConfirmar(app)
  }
})
