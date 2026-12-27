import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'
import { sembrar } from '../src/main/biblioteca/semilla'
import type { ApiShinobi } from '../src/shared/ipc'
import { T_MEDIO } from '../src/renderer/src/vistas/editor/estilo/textosMedio'
import { EST } from '../src/renderer/src/vistas/estilos/textos'
import { idSemilla } from './fixtures/editor'
import { carpeta, leerCancion, leerConfig } from './fixtures/separacion'
import { leerCatalogo } from './fixtures/temas'
import { salirSinConfirmar } from './salir'
import { crearTemporal } from './temporales'

/** Imagen o video de fondo (propuesta 048, MED-1 y MED-2) con el worker, el protocolo y la exportación reales. */
const python = (codigo: string, ...args: string[]): string =>
  execFileSync(
    process.env.SHINOBI_UV ?? 'uv',
    ['run', '--project', resolve('..', 'worker'), 'python', '-c', codigo, ...args],
    { encoding: 'utf8' }
  )

/** Video de 40 fotogramas a 24 FPS con su número en 6 barras, en la franja de arriba (sin letra). */
const GENERAR = `
import av, sys, numpy as np
c = av.open(sys.argv[1], "w"); s = c.add_stream("libvpx-vp9", rate=24)
s.width, s.height, s.pix_fmt, s.bit_rate = 640, 480, "yuv420p", 2000000
for n in range(40):
    im = np.full((480, 640, 3), 60, np.uint8)
    for b in range(6): im[:40, b * 640 // 6:(b + 1) * 640 // 6] = 255 if n >> b & 1 else 0
    c.mux(s.encode(av.VideoFrame.from_ndarray(im, "rgb24")))
c.mux(s.encode(None)); c.close()`
const LEER = `
import av, sys, json
c = av.open(sys.argv[1]); r = []
for f in c.decode(video=0):
    g = f.to_ndarray(format="gray")[15]
    r.append(sum(int(g[int((b + .5) * f.width / 6)] > 128) << b for b in range(6)))
print(json.dumps(r))`

const lanzar = (datos: string, extra: Record<string, string> = {}): Promise<ElectronApplication> =>
  electron.launch({
    args: ['.'],
    cwd: process.cwd(),
    env: { ...process.env, SHINOBI_DATOS: datos, SHINOBI_SILENCIAR_AUDIO: '1', ...extra }
  })

test('un video de fondo se añade a un tema, se ve y se exporta en su fotograma exacto', async () => {
  test.setTimeout(240_000)
  const datos = crearTemporal('fondo')
  const salida = crearTemporal('fondo-salida')
  await sembrar(datos, { temas: true })
  const config = leerConfig(datos)
  config.instalacion.estado = 'completa'
  config.exportacion = { carpeta: salida }
  writeFileSync(join(datos, 'config.json'), JSON.stringify(config))
  const video = join(salida, 'origen.webm')
  python(GENERAR, video)

  // 1. En Estilos: añadir, ver en la vista previa y guardar en el tema.
  let app = await lanzar(datos, { SHINOBI_DIALOGO_PRUEBAS: video })
  try {
    const v = await app.firstWindow()
    await v.getByRole('button', { name: EST.titulo, exact: true }).click()
    await v.getByRole('button', { name: T_MEDIO.anadir }).click()
    const capa = v.locator('video[data-fondo-medio]')
    await expect(capa).toBeVisible({ timeout: 60_000 })
    await expect
      .poll(() => capa.evaluate((x) => (x as HTMLVideoElement).readyState))
      .toBeGreaterThanOrEqual(2)
    await v.getByRole('button', { name: 'Guardar en el tema…' }).click()
    await v
      .getByRole('dialog')
      .getByRole('button', { name: /^Guardar en «/ })
      .click()
    await expect(v.getByRole('dialog')).toHaveCount(0)
  } finally {
    await salirSinConfirmar(app)
  }
  const tema = leerCatalogo(datos).temas.find(
    (t: { estilo: { fondo_medio?: unknown } }) => t.estilo.fondo_medio
  )
  const medio = tema.estilo.fondo_medio
  expect(medio).toMatchObject({ tipo: 'video', fps: 24, oscurecer: 0.4 })
  expect(readdirSync(join(datos, 'fondos')).sort()).toEqual([
    `${medio.id}.json`,
    `${medio.id}.webm`
  ])

  // 2. Una canción de 3 s con ese fondo: 72 fotogramas, y el video (40) da casi dos vueltas.
  const id = idSemilla(20)
  const cancion = leerCancion(datos, id)
  cancion.metadatos.duracion_ms = 3000
  cancion.estilo = { ...cancion.estilo, fondo_medio: { ...medio, oscurecer: 0 } }
  cancion.apariencia = { modo: 'propio' }
  writeFileSync(join(carpeta(datos, id), 'cancion.json'), JSON.stringify(cancion, null, 2))
  app = await lanzar(datos)
  try {
    const v = await app.firstWindow()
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
    const vistos = JSON.parse(python(LEER, join(salida, archivo))) as number[]
    expect(vistos).toEqual(Array.from({ length: 72 }, (_, n) => n % 40))
  } finally {
    await salirSinConfirmar(app)
  }
  expect(readFileSync(join(datos, 'fondos', `${medio.id}.json`), 'utf8')).toContain(medio.id)
})
