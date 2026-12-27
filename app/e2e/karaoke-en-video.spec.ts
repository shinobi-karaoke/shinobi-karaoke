import { execFileSync } from 'node:child_process'
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import type { ApiShinobi } from '../src/shared/ipc'
import { BIB_VIDEO } from '../src/renderer/src/sesion/textos'
import { TRATO } from '../src/renderer/src/vistas/anadir/textos'
import {
  cerrar,
  idDe,
  lanzar,
  leerCancion,
  leerConfig,
  preparar,
  tarjeta
} from './fixtures/separacion'
import { crearTemporal } from './temporales'

/** Karaoke que ya viene en video (ADR 0037), con el worker, los dobles de YouTube y la exportación reales. */
const python = (codigo: string, ...args: string[]): string =>
  execFileSync(
    process.env.SHINOBI_UV ?? 'uv',
    ['run', '--project', resolve('..', 'worker'), 'python', '-c', codigo, ...args],
    { encoding: 'utf8' }
  )

/** 12 s de audio y 10 s de video: el último fotograma tiene que aguantar hasta el final. */
const GENERAR = `
import av, sys, numpy as np
c = av.open(sys.argv[1], "w"); s = c.add_stream("libvpx-vp9", rate=10); a = c.add_stream("libopus", rate=48000)
s.width, s.height, s.pix_fmt = 160, 90, "yuv420p"
for n in range(100): c.mux(s.encode(av.VideoFrame.from_ndarray(np.full((90, 160, 3), 2 * n, np.uint8), "rgb24")))
c.mux(s.encode(None))
t = np.arange(48000 * 12) / 48000
f = av.AudioFrame.from_ndarray((0.3 * np.sin(2764 * t)).astype(np.float32)[None], "flt", "mono"); f.sample_rate = 48000
c.mux(a.encode(f)); c.mux(a.encode(None)); c.close()`

/** Gris del centro de cada fotograma y negro en las franjas de arriba y abajo. */
const LEER = `
import av, sys, json
r = []
for f in av.open(sys.argv[1]).decode(video=0):
    g = f.to_rgb().to_ndarray()
    assert g[4, 320].max() < 12, "la franja no es negra"
    r.append(int(g[240, 320, 0]))
print(json.dumps(r))`

async function elegirVideo(v: Page): Promise<void> {
  await v.getByRole('radio', { name: 'Instrumental' }).check()
  await expect(v.getByRole('group', { name: TRATO.titulo })).toBeVisible()
}

test('de YouTube: queda lista, se ve sin nada encima, se exporta y se le puede poner letra', async () => {
  test.setTimeout(150_000)
  const env = preparar('video-yt', { segundos: 2, pasos: 4 })
  const salida = crearTemporal('video-yt-salida')
  const falsos = crearTemporal('video-yt-falsos')
  cpSync(join(process.cwd(), 'e2e', 'fixtures', 'youtube'), falsos, { recursive: true })
  const ficha = join(falsos, 'Normal_0001.json')
  writeFileSync(
    ficha,
    JSON.stringify({
      ...JSON.parse(readFileSync(ficha, 'utf8')),
      title: 'Prueba - Tema inventado (Karaoke)',
      duration: 12
    })
  )
  const config = leerConfig(env.datos)
  config.aviso_youtube_aceptado = new Date().toISOString()
  config.exportacion = { carpeta: salida }
  writeFileSync(join(env.datos, 'config.json'), JSON.stringify(config))
  const app = await lanzar(env, {
    SHINOBI_YTDLP_FALSO: falsos,
    SHINOBI_SILENCIAR_AUDIO: '1',
    SHINOBI_PANTALLA_COMPLETA_SIMULADA: '1',
    SHINOBI_LRCLIB_URL: 'http://127.0.0.1:1'
  })
  try {
    const v = await app.firstWindow()
    await v.getByRole('button', { name: 'Añadir canción' }).first().click()
    await v.getByRole('radio', { name: 'Enlaces de YouTube' }).click()
    await v.getByLabel('Enlaces de YouTube').fill('https://www.youtube.com/watch?v=Normal_0001')
    await v.getByLabel('Enlaces de YouTube').press('Enter')
    await expect(v.getByRole('radio', { name: 'Instrumental' })).toBeVisible()
    await elegirVideo(v)
    await v.getByRole('radio', { name: TRATO.youtube.video }).check()
    // El título dice «Karaoke»: la casilla viene marcada.
    await expect(v.getByRole('checkbox', { name: TRATO.talCual })).toBeChecked()
    await v.screenshot({ path: test.info().outputPath('trato.png') })
    await v.getByRole('button', { name: 'Siguiente' }).click()
    await v.getByLabel('Título').fill('Tema en video')
    await v
      .getByRole('button', { name: /^(Añadir|Continuar|Descargar)/ })
      .last()
      .click()

    await expect(v.getByRole('heading', { level: 1, name: /Biblioteca/ })).toBeVisible({
      timeout: 60_000
    })
    const id = idDe(env.datos, 'Tema en video')
    const c = leerCancion(env.datos, id)
    expect(c).toMatchObject({
      estado: 'lista',
      letra: null,
      fuente: { instrumental: true, tal_cual: true },
      estilo: { fondo_medio: { tipo: 'video', ajuste: 'ajustar', oscurecer: 0 } }
    })
    expect(c.fuente.video_pendiente).toBeUndefined()
    expect(readdirSync(join(env.datos, 'fondos'))).toContain(`${c.estilo.fondo_medio.id}.webm`)
    expect(readdirSync(join(env.datos, 'biblioteca', id, 'fuente'))).not.toContain('video.webm')

    // Se ve el video, sin título ni letra.
    await tarjeta(v, 'Tema en video')
      .getByRole('button', { name: /^Reproducir/ })
      .click()
    const capa = v.getByRole('dialog', { name: 'Reproductor de «Tema en video»' })
    const video = capa.locator('video[data-fondo-medio]')
    await expect(video).toBeVisible()
    await expect
      .poll(() => video.evaluate((x) => (x as HTMLVideoElement).currentTime), { timeout: 15_000 })
      .toBeGreaterThan(0.5)
    await expect(capa.locator('[data-linea], [data-indicador]')).toHaveCount(0)
    await v.screenshot({ path: test.info().outputPath('reproductor.png') })
    await v.keyboard.press('Escape')
    await expect(capa).toHaveCount(0)

    // Se exporta el video, con sus fotogramas y nada encima salvo la marca de agua.
    const archivo = await v.evaluate(async (cancionId) => {
      const api = (globalThis as unknown as { shinobi: ApiShinobi }).shinobi.exportacion
      await api.perfiles()
      const { destinoId } = await api.destinoPropuesto({ cancionId, formato: 'webm_vp9' })
      const { trabajoId } = await api.iniciar({
        cancionId,
        formato: 'webm_vp9',
        ancho: 640,
        alto: 480,
        fps: 24,
        audio: 'instrumental',
        destinoId
      })
      for (;;) {
        const e = (await api.estado()).find((x) => x.trabajoId === trabajoId)
        if (e?.estado === 'terminada') return e.error ? JSON.stringify(e.error) : e.archivo
        await new Promise((r) => setTimeout(r, 250))
      }
    }, id)
    const grises = JSON.parse(python(LEER, join(salida, archivo))) as number[]
    expect(grises).toHaveLength(12 * 24)
    // El doble cambia de gris cada 100 ms: 40, 60, …, 220 (el fotograma n enseña el instante n / 24).
    grises.forEach((g, n) => {
      const esperado = 40 + (Math.floor((n * 10) / 24 + 1e-6) % 10) * 20
      expect(Math.abs(g - esperado), `fotograma ${n}`).toBeLessThan(9)
    })

    // Ponerle letra: el video pasa a ser el fondo.
    await tarjeta(v, 'Tema en video').locator('[aria-haspopup="menu"]').click()
    await expect(v.getByRole('menuitem', { name: 'Editar', exact: true })).toHaveCount(0)
    await v.getByRole('menuitem', { name: BIB_VIDEO.ponerLetra }).click()
    await v.getByRole('dialog').getByRole('button', { name: BIB_VIDEO.confirmar }).click()
    await expect.poll(() => leerCancion(env.datos, id).estado).toBe('borrador')
    const d = leerCancion(env.datos, id)
    expect(d.fuente.tal_cual).toBeUndefined()
    expect(d.estilo.fondo_medio.oscurecer).toBeGreaterThan(0)
  } finally {
    await cerrar(app)
  }
})

test('de un archivo: el video dura lo que la canción y con voz va de fondo', async () => {
  test.setTimeout(120_000)
  const env = preparar('video-archivo', { segundos: 2, pasos: 4 })
  const origen = join(crearTemporal('video-origen'), 'Prueba - Con imagen.webm')
  python(GENERAR, origen)
  const app = await lanzar(env, {
    SHINOBI_DIALOGO_PRUEBAS: origen,
    SHINOBI_LRCLIB_URL: 'http://127.0.0.1:1'
  })
  try {
    const v = await app.firstWindow()
    await v.getByRole('button', { name: 'Añadir canción' }).first().click()
    await v.getByRole('button', { name: /^Elegir archivos/ }).click()
    await elegirVideo(v)
    await v.getByRole('radio', { name: TRATO.local.video }).check()
    await expect(v.getByRole('checkbox', { name: TRATO.talCual })).not.toBeChecked()
    await v.getByRole('radio', { name: 'Con voz' }).check()
    await expect(v.getByRole('checkbox', { name: TRATO.talCual })).toHaveCount(0)
    await v.getByRole('button', { name: 'Siguiente' }).click()
    await v
      .getByRole('button', { name: /^(Añadir|Continuar)/ })
      .last()
      .click()
    await expect
      .poll(
        () => {
          // La app puede estar escribiendo el archivo en ese instante.
          try {
            return leerCancion(env.datos, idDe(env.datos, 'Con imagen')).pasos.fuente.estado
          } catch {
            return null
          }
        },
        { timeout: 60_000 }
      )
      .toBe('completado')
    const c = leerCancion(env.datos, idDe(env.datos, 'Con imagen'))
    expect(c.fuente.instrumental).toBeUndefined()
    expect(c.fuente.ruta_pendiente).toBeUndefined()
    expect(c.estilo.fondo_medio).toMatchObject({ tipo: 'video', ajuste: 'llenar', fps: 10 })
    expect(
      Math.abs(c.estilo.fondo_medio.duracion_ms - c.metadatos.duracion_ms)
    ).toBeLessThanOrEqual(100)
  } finally {
    await cerrar(app)
  }
})
