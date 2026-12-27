import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { sembrar } from '../src/main/biblioteca/semilla'
import { lanzar, leerConfig, preparar } from './fixtures/separacion'
import { salirSinConfirmar } from './salir'
import { crearTemporal } from './temporales'

/** 12 s de imagen y de sonido, en archivos separados como los de YouTube. */
const GENERAR = `
import sys, av, numpy as np
with av.open(sys.argv[1], 'w') as f:
    p = f.add_stream('libvpx-vp9', rate=30, options={'cpu-used': '8', 'g': '30'})
    p.width, p.height, p.pix_fmt = 320, 180, 'yuv420p'
    for n in range(360):
        x = np.full((180, 320, 3), 30, dtype=np.uint8); x[:, : n * 320 // 360] = (200, 40, 60)
        f.mux(p.encode(av.VideoFrame.from_ndarray(x, format='rgb24')))
    f.mux(p.encode(None))
with av.open(sys.argv[2], 'w') as f:
    p = f.add_stream('libopus', rate=48000, layout='stereo')
    t = np.arange(12 * 48000) / 48000
    o = (np.sin(2 * np.pi * 330 * t) * 0.2).astype(np.float32)
    a = av.AudioFrame.from_ndarray(np.stack([o, o]), format='fltp', layout='stereo'); a.rate = 48000
    f.mux(p.encode(a)); f.mux(p.encode(None))
`

const PANTALLAS = JSON.stringify([
  { id: 1, label: 'Principal', bounds: { x: 0, y: 0, width: 1920, height: 1080 } },
  { id: 2, label: 'Escenario', bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
])

const desfase = (p: Page) =>
  p.evaluate(() => {
    const v = document.querySelector<HTMLVideoElement>('video[data-fondo-medio]')
    return v ? { t: v.currentTime, listo: v.readyState, error: v.error?.code ?? null } : null
  })

/** Karaoke de YouTube sin descargar (ADR 0042), pedido desde el celular y cantado en la otra pantalla. */
test('un karaoke pedido se reproduce en directo, sin guardar nada, y se maneja desde el panel', async () => {
  test.setTimeout(100_000)
  const env = preparar('sala-directo', { segundos: 2, pasos: 4 })
  await sembrar(env.datos)
  const falsos = crearTemporal('sala-directo-falsos')
  const python = join(
    process.cwd(),
    '../worker/.venv',
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'
  )
  execFileSync(python, ['-I', '-c', GENERAR, join(falsos, 'v.webm'), join(falsos, 'a.webm')])
  const pedidos: string[] = []
  const servidor = createServer((req, res) => {
    const datos = readFileSync(join(falsos, req.url!.slice(1)))
    const [, a, b] = /bytes=(\d+)-(\d+)/.exec(req.headers.range ?? '')!
    pedidos.push(req.url!)
    const trozo = datos.subarray(Number(a), Number(b) + 1)
    res.writeHead(206, {
      'Content-Range': `bytes ${a}-${Number(a) + trozo.length - 1}/${datos.length}`,
      'Content-Length': trozo.length
    })
    res.end(trozo)
  })
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`
  const titulo = 'Tema directo (Karaoke)'
  const formato = { ext: 'webm', protocol: 'https' }
  const ficha = { id: 'Normal_0001', title: titulo, channel: 'Canal inventado', duration: 12 }
  writeFileSync(
    join(falsos, 'Normal_0001.json'),
    JSON.stringify({
      ...ficha,
      formats: [
        { ...formato, format_id: 'v', url: `${base}/v.webm`, vcodec: 'vp9', height: 180 },
        { ...formato, format_id: 'a', url: `${base}/a.webm`, acodec: 'opus', abr: 128 }
      ]
    })
  )
  writeFileSync(join(falsos, 'busqueda.json'), JSON.stringify({ entries: [ficha] }))
  const config = leerConfig(env.datos)
  config.aviso_youtube_aceptado = new Date().toISOString()
  writeFileSync(join(env.datos, 'config.json'), JSON.stringify(config))
  const app = await lanzar(env, {
    SHINOBI_YTDLP_FALSO: falsos,
    SHINOBI_SILENCIAR_AUDIO: '1',
    SHINOBI_SALA_HOST: '127.0.0.1',
    SHINOBI_LRCLIB_URL: 'http://127.0.0.1:1',
    SHINOBI_PANTALLAS_SIMULADAS: PANTALLAS,
    SHINOBI_PANTALLA_COMPLETA_SIMULADA: '1'
  })
  try {
    const v = await app.firstWindow()
    await v.locator('[data-boton-cola]').click()
    await v.getByRole('button', { name: 'Pedir desde el celular…' }).click()
    const dialogo = v.getByRole('dialog')
    // Se elige antes de abrir la sala.
    await expect(dialogo.getByLabel('Solo reproducirlos')).toBeChecked()
    await v.screenshot({ path: test.info().outputPath('antes-de-abrir.png') })
    await dialogo.getByRole('button', { name: 'Abrir la sala' }).click()
    const enlace = (await dialogo.locator('[data-qr]').getAttribute('data-qr'))!
    const nueva = app.waitForEvent('window')
    await app.evaluate(({ BrowserWindow }, url) => {
      const c = new BrowserWindow({ webPreferences: { partition: 'celular', sandbox: true } })
      void c.loadURL(url)
    }, enlace)
    const celular = await nueva
    await celular.getByLabel('Tu nombre').fill('Ana')
    await celular.getByRole('button', { name: 'Entrar', exact: true }).click()
    await celular.getByRole('button', { name: 'YouTube' }).click()
    await celular.getByLabel('Canción o artista').fill('directo')
    await celular.getByRole('button', { name: 'Buscar', exact: true }).click()
    await celular.getByRole('button', { name: `Pedir «${titulo}»` }).click({ timeout: 20_000 })
    await celular.getByRole('button', { name: /^Cola/ }).click()
    await expect(celular.getByText('Canta: Ana')).toBeVisible({ timeout: 20_000 })
    await dialogo.getByRole('button', { name: 'Listo' }).click()
    await expect(v.locator('[data-sin-descargar]')).toHaveText('Sin descargar')

    const otra = app.waitForEvent('window')
    await v.evaluate(() =>
      (
        window as unknown as { shinobi: { sesion: { abrir(p: unknown): Promise<unknown> } } }
      ).shinobi.sesion.abrir({ pantallaId: 2, pantallaCompleta: false, inicio: { tipo: 'cola' } })
    )
    const escenario = await otra
    const posicion = v.getByRole('slider', { name: `Posición de «${titulo}»` })
    await expect(posicion).toBeVisible({ timeout: 20_000 })
    await expect
      .poll(async () => (await desfase(escenario))?.t ?? 0, { timeout: 20_000 })
      .toBeGreaterThan(1)
    expect((await desfase(escenario))!.error).toBeNull()

    // En pausa, la imagen se queda donde el sonido; al mover la posición, van juntos.
    await v.getByRole('button', { name: 'Pausa', exact: true }).click()
    await posicion.evaluate((e: HTMLInputElement) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(e, '8000')
      e.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await expect
      .poll(async () => Math.abs(((await desfase(escenario))?.t ?? 0) - 8), { timeout: 10_000 })
      .toBeLessThan(0.1)
    await expect(posicion).toHaveAttribute('aria-valuetext', /^8 segundos/)
    // Y no se mueve: el video está detenido, no corriendo y volviendo atrás.
    const enMarcha = () => escenario.evaluate(() => !document.querySelector('video')!.paused)
    expect(await enMarcha()).toBe(false)
    await v.waitForTimeout(1200)
    expect(Math.abs((await desfase(escenario))!.t - 8)).toBeLessThan(0.1)
    await v.getByRole('button', { name: 'Reanudar', exact: true }).click()
    await expect.poll(enMarcha).toBe(true)
    await v.getByRole('button', { name: 'Pausa', exact: true }).click()
    await expect.poll(enMarcha).toBe(false)

    // Quién canta se cambia desde el panel y sale en la otra pantalla; el QR, unos segundos.
    await v
      .getByRole('button', { name: `Más acciones de «${titulo}»` })
      .last()
      .click()
    await v.getByRole('menuitem', { name: 'Quién canta…' }).click()
    await v.getByLabel('Nombre', { exact: true }).fill('Ana y Luis')
    await v.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(escenario.getByTestId('rotulo-canta')).toHaveText('Canta: Ana y Luis')
    await v.getByRole('button', { name: 'Mostrar el QR en pantalla' }).click()
    await expect(escenario.getByTestId('tarjeta-sala')).toBeVisible()
    await escenario.waitForTimeout(700)
    // Encima de todo, no solo presentes: `toBeVisible` no ve lo que los tapa.
    const tapados = await escenario.evaluate(() =>
      ['rotulo-canta', 'tarjeta-sala'].filter((id) => {
        const e = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
        const capa = e.parentElement!
        capa.style.pointerEvents = 'auto'
        const c = e.getBoundingClientRect()
        const arriba = document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2)
        capa.style.pointerEvents = ''
        return !e.contains(arriba)
      })
    )
    expect(tapados).toEqual([])
    await escenario.screenshot({ path: test.info().outputPath('sobre.png') })
    await v.getByRole('button', { name: 'Quitar el QR' }).click()
    await expect(escenario.getByTestId('tarjeta-sala')).toHaveCount(0)

    // El volumen de la otra pantalla y el ancho del panel se recuerdan.
    await v.getByRole('button', { name: 'Silenciar: Volumen' }).click()
    const panel = v.locator('#panel-cola')
    const antes = (await panel.boundingBox())!
    const ventana = await v.evaluate(() => [innerWidth, innerHeight] as const)
    expect(Math.round(antes.y + antes.height)).toBe(ventana[1])
    await v.locator('[data-divisor="cola"]').focus()
    await v.keyboard.press('End')
    await expect
      .poll(async () => Math.round((await panel.boundingBox())!.width))
      .toBe(Math.max(320, Math.floor(ventana[0] / 2)))
    await v.screenshot({ path: test.info().outputPath('panel.png') })
    await escenario.screenshot({ path: test.info().outputPath('escenario.png') })
    await expect
      .poll(() => {
        const c = leerConfig(env.datos)
        return [c.reproductor.silenciado, c.biblioteca.ancho_cola > 320]
      })
      .toEqual([true, true])

    // En disco solo queda la ficha: ni sonido ni video.
    const biblioteca = join(env.datos, 'biblioteca')
    const id = readdirSync(biblioteca).find((d) => {
      const r = join(biblioteca, d, 'cancion.json')
      return existsSync(r) && readFileSync(r, 'utf8').includes(titulo)
    })!
    expect(JSON.parse(readFileSync(join(biblioteca, id, 'cancion.json'), 'utf8'))).toMatchObject({
      estado: 'lista',
      fuente: { directo: true, tal_cual: true }
    })
    const archivos = readdirSync(join(biblioteca, id), { recursive: true }).map(String)
    expect(archivos.filter((n) => /\.(webm|opus|flac|m4a|mp4)$/.test(n))).toEqual([])
    expect(new Set(pedidos)).toEqual(new Set(['/a.webm', '/v.webm']))
  } finally {
    await salirSinConfirmar(app)
    servidor.close()
  }
})
