import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { VOZ_SINTETICA } from './fixtures/lrclib/servidor'
import { escribirWavConVoz } from './fixtures/lrclib/wavConVoz'
import {
  cerrar,
  idDe,
  irAAnadir,
  lanzar,
  leerCancion,
  pasarADatos,
  preparar,
  volverABiblioteca
} from './fixtures/separacion'
import { conTemas, leerCatalogo } from './fixtures/temas'

/** ADR 0051: la letra que está junto al audio y el tema con la portada. Sin red. */

const captura = async (v: Page, n: string): Promise<void> => {
  if (process.env.SHINOBI_CAPTURAS_AUTO)
    await v.screenshot({ path: join(process.env.SHINOBI_CAPTURAS_AUTO, `${n}.png`) })
}

test('el .lrc junto al audio llega solo a «Lista para revisar» sin conexión', async () => {
  test.setTimeout(120_000)
  const e = preparar('letra-local', { segundos: 3, pasos: 6 })
  escribirWavConVoz(e.wav)
  const { periodoMs, desfaseMs, duracionPulsoMs } = VOZ_SINTETICA
  const marca = (ms: number): string =>
    `[00:${String(Math.floor(ms / 1000)).padStart(2, '0')}.${String((ms % 1000) / 10).padStart(2, '0')}]`
  writeFileSync(
    e.wav.replace(/\.wav$/, '.lrc'),
    Array.from({ length: 6 }, (_, i) => {
      const a = desfaseMs + i * periodoMs
      const texto = i === 2 ? '(coro inventado)' : `Verso inventado ${String(i + 1)}`
      return `${marca(a)}${texto}\n${marca(a + duracionPulsoMs)}`
    }).join('\n')
  )
  const app = await lanzar(e, { SHINOBI_LRCLIB_URL: 'http://lrclib.invalid' })
  try {
    const v = await app.firstWindow()
    await irAAnadir(v)
    await v.getByRole('button', { name: 'Elegir archivos…' }).click()
    await pasarADatos(v)
    await expect(
      v.getByText('Letra encontrada junto al archivo: Mi tema de prueba.lrc')
    ).toBeVisible({ timeout: 30_000 })
    await captura(v, 'anadir-letra-local')
    await v.getByLabel('Título').fill('Tema local')
    await v.getByRole('button', { name: 'Continuar' }).click()
    await expect(v.getByRole('button', { name: 'Volver a la biblioteca' })).toBeVisible({
      timeout: 30_000
    })
    const id = idDe(e.datos, 'Tema local')
    await expect
      .poll(() => leerCancion(e.datos, id).preparacion?.estado, { timeout: 90_000 })
      .toBe('lista_para_revisar')
    const c = leerCancion(e.datos, id)
    expect(c.letra).toMatchObject({ origen: 'archivo', lrclib_id: null })
    expect(c.letra.lineas.find((l: { texto: string }) => l.texto.startsWith('('))).toMatchObject({
      parte: 'coro'
    })
    await expect(v.getByText('Letra del archivo que estaba junto al audio.')).toBeVisible()
    await expect(v.getByText('1 candidata', { exact: true })).toBeVisible()
    await captura(v, 'progreso-letra-local')
    await volverABiblioteca(v)
    await expect(v.getByText('Tema local').first()).toBeVisible()
  } finally {
    await cerrar(app)
  }
})

test('crear un tema con la portada: se ve antes, se ajusta y queda en todo el disco', async () => {
  test.setTimeout(120_000)
  await conTemas('tema-portada', async (v, datos) => {
    const id = readdirSync(join(datos, 'biblioteca')).find((x) => {
      try {
        const c = leerCancion(datos, x)
        return Boolean(c.metadatos.album && c.metadatos.artista)
      } catch {
        return false
      }
    })!
    const { titulo, album, artista } = leerCancion(datos, id).metadatos
    // Portada inventada con su «título» en la mitad de arriba.
    const png = Buffer.from(
      await v.evaluate(() => {
        const c = document.createElement('canvas')
        c.width = c.height = 600
        const x = c.getContext('2d')!
        const g = x.createLinearGradient(0, 0, 600, 600)
        g.addColorStop(0, '#d02030')
        g.addColorStop(1, '#f0a020')
        x.fillStyle = g
        x.fillRect(0, 0, 600, 600)
        x.fillStyle = '#ffffff'
        x.font = 'bold 90px sans-serif'
        x.fillText('DISCO', 130, 160)
        x.fillText('INVENTADO', 20, 260)
        x.beginPath()
        x.arc(300, 470, 90, 0, 7)
        x.fill()
        return c.toDataURL('image/png').split(',')[1]!
      }),
      'base64'
    )
    await expect(async () => {
      await v
        .getByRole('button', { name: `Más acciones de «${titulo}»`, exact: true })
        .first()
        .click()
      await v.getByRole('menuitem', { name: 'Crear tema con la portada…' }).click({ timeout: 1500 })
    }).toPass({ timeout: 15_000 })
    const d = v.getByRole('dialog', { name: 'Crear tema con la portada' })
    await expect(d.getByText('Esta canción no tiene portada.', { exact: false })).toBeVisible()
    await expect(d.getByRole('button', { name: 'Crear tema' })).toBeDisabled()
    await d
      .locator('input[type=file]')
      .setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: png })
    const mesa = d.getByRole('application')
    await expect(mesa).toBeVisible()
    await expect(d.getByText(/^Se lee bien: contraste/)).toBeVisible()
    await expect(d.getByText('Aquí empieza tu canción').first()).toBeVisible()
    await v.waitForTimeout(300)
    await captura(v, 'tema-portada')
    const pixeles = () => mesa.evaluate((c) => (c as HTMLCanvasElement).toDataURL())
    const antes = await pixeles()
    await mesa.press('ArrowDown')
    await mesa.press('+')
    await expect.poll(pixeles).not.toBe(antes)
    await d.getByRole('slider', { name: 'Oscurecer' }).fill('0')
    await expect(d.getByText(/^Cuesta leerla: contraste/)).toBeVisible()
    await d.getByRole('slider', { name: 'Oscurecer' }).fill('0.5')
    await d.getByLabel('Nombre del tema').fill('Tema del disco')
    await d
      .getByRole('radio', { name: `Todo el disco «${String(album)}»` })
      .scrollIntoViewIfNeeded()
    await captura(v, 'tema-portada-abajo')
    await d.getByRole('button', { name: 'Crear tema' }).click()
    await expect(d).toHaveCount(0)
    await expect(
      v.getByTestId('toast').filter({ hasText: 'Tema «Tema del disco» creado' })
    ).toBeVisible()
    const catalogo = leerCatalogo(datos)
    const tema = catalogo.temas.find((t: { nombre: string }) => t.nombre === 'Tema del disco')
    expect(tema.estilo.fondo_medio).toMatchObject({ tipo: 'imagen', oscurecer: 0.5 })
    expect(catalogo.asignaciones.albumes).toContainEqual(
      expect.objectContaining({ nombre_album: album, nombre_artista: artista, tema_id: tema.id })
    )
    const medida = await v.evaluate(async (u) => {
      const b = await createImageBitmap(await (await fetch(u)).blob())
      return [b.width, b.height]
    }, `shinobi-media://fondos/${tema.estilo.fondo_medio.id}.jpg`)
    expect(medida).toEqual([1920, 1080])
    await captura(v, 'biblioteca-con-tema')
  })
})
