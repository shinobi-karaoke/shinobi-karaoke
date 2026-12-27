import { _electron as electron, expect, test, type Page } from '@playwright/test'
import { sembrar } from '../src/main/biblioteca/semilla'
import type { EstadoSesionIpc } from '../src/shared/sesion'
import { salirSinConfirmar } from './salir'
import { crearTemporal } from './temporales'

/** Sala en red local (ADR 0038): de abrirla a ver en la pantalla quién canta, con un celular real. */

interface Api {
  shinobi: { sesion: { abrir(p: unknown): Promise<unknown>; estado(): Promise<EstadoSesionIpc> } }
  shinobiReproductor: { sesion: { informar(i: unknown): Promise<unknown> } }
}
const CAPTURAS = process.env.SHINOBI_CAPTURAS_SALA

test('un invitado pide desde el celular; con aprobación, espera; y la pantalla dice quién canta', async () => {
  test.setTimeout(90_000)
  const datos = crearTemporal('sala')
  await sembrar(datos)
  const app = await electron.launch({
    args: ['.'],
    cwd: process.cwd(),
    env: {
      ...process.env,
      SHINOBI_DATOS: datos,
      SHINOBI_SILENCIAR_AUDIO: '1',
      SHINOBI_LRCLIB_URL: 'http://127.0.0.1:1',
      SHINOBI_SALA_HOST: '127.0.0.1',
      SHINOBI_PANTALLAS_SIMULADAS: JSON.stringify([
        { id: 1, label: 'Principal', bounds: { x: 0, y: 0, width: 1280, height: 720 } },
        { id: 2, label: 'Escenario', bounds: { x: 0, y: 0, width: 1280, height: 720 } }
      ]),
      SHINOBI_PANTALLA_COMPLETA_SIMULADA: '1'
    }
  })
  const foto = async (p: Page, n: string) => {
    if (CAPTURAS) await p.screenshot({ path: `${CAPTURAS}/${n}.png` })
  }
  try {
    const principal = await app.firstWindow()
    await expect(principal.getByRole('heading', { level: 1, name: /Biblioteca/ })).toBeVisible()
    await principal.locator('[data-boton-cola]').click()
    await principal.getByRole('button', { name: 'Pedir desde el celular…' }).click()
    const dialogo = principal.getByRole('dialog')
    await dialogo.getByRole('button', { name: 'Abrir la sala' }).click()
    const enlace = (await dialogo.locator('[data-qr]').getAttribute('data-qr'))!
    expect(enlace).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#[A-Z2-9]{6}$/)

    // El celular: una ventana aparte, sin preload y con su propia sesión.
    const nueva = app.waitForEvent('window')
    await app.evaluate(({ BrowserWindow }, url) => {
      const v = new BrowserWindow({
        width: 390,
        height: 760,
        useContentSize: true,
        webPreferences: { partition: 'celular', sandbox: true }
      })
      void v.loadURL(url)
    }, enlace)
    const celular = await nueva
    const errores: string[] = []
    celular.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
    await foto(celular, 'celular-entrar')
    await celular.getByLabel('Tu nombre').fill('Ana')
    await celular.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(celular.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()

    // La casilla cambia cuando la app confirma: `check()` exigiría que fuera al instante.
    const aprobar = dialogo.getByLabel(/^Aprobar cada canción/)
    const pedir = celular.getByRole('button', { name: /^Pedir «/ })
    await pedir.first().click()
    await expect(celular.getByRole('status')).toContainText('está en la cola')
    await foto(celular, 'celular-canciones')
    const estado = () =>
      principal.evaluate(() => (window as unknown as Api).shinobi.sesion.estado())
    expect((await estado()).pendientes[0]).toMatchObject({ canta: 'Ana' })

    await aprobar.click()
    await expect(aprobar).toBeChecked()
    await pedir.nth(1).click()
    await expect(celular.getByRole('status')).toContainText('Falta que la aprueben')
    expect((await estado()).pendientes).toHaveLength(1)
    await expect(dialogo.getByRole('button', { name: /^Aceptar «/ })).toBeVisible()
    await foto(principal, 'dialogo')
    await dialogo.getByRole('button', { name: /^Aceptar «/ }).click()
    await expect.poll(async () => (await estado()).pendientes.length).toBe(2)

    await celular.getByRole('button', { name: /^Cola/ }).click()
    await expect(celular.getByRole('button', { name: /^Retirar «/ })).toHaveCount(2)
    await foto(celular, 'celular-cola')
    // Pide otra y la retira: quedan dos.
    await aprobar.click()
    await expect(aprobar).not.toBeChecked()
    await celular.getByRole('button', { name: 'Canciones' }).click()
    await pedir.nth(1).click()
    await expect.poll(async () => (await estado()).pendientes.length).toBe(3)
    await celular.getByRole('button', { name: /^Cola/ }).click()
    await celular
      .getByRole('button', { name: /^Retirar «/ })
      .last()
      .click()
    await expect.poll(async () => (await estado()).pendientes.length).toBe(2)
    await dialogo.getByRole('button', { name: 'Listo' }).click()
    await expect(principal.getByText('Canta: Ana')).toHaveCount(2)

    // La pantalla del público: cuenta con quién canta y el QR.
    const ventana = app.waitForEvent('window')
    await principal.evaluate(() =>
      (window as unknown as Api).shinobi.sesion.abrir({
        pantallaId: 2,
        pantallaCompleta: false,
        inicio: { tipo: 'cola' }
      })
    )
    const publico = await ventana
    await expect
      .poll(async () => (await estado()).sesion?.fase, { timeout: 30_000 })
      .toBe('reproduciendo')
    await expect(publico.getByTestId('tarjeta-sala')).toHaveCount(0)
    const { sesion, activa } = await estado()
    await publico.evaluate(
      ([sesionId, entradaId]) =>
        (window as unknown as Api).shinobiReproductor.sesion.informar({
          tipo: 'fin',
          sesionId,
          entradaId
        }),
      [sesion!.sesionId, activa!.entradaId] as const
    )
    await expect(publico.getByTestId('tarjeta-siguiente')).toContainText('Canta: Ana')
    await expect(publico.getByTestId('tarjeta-sala')).toBeVisible()
    await foto(publico, 'publico')

    await principal.getByRole('button', { name: /^Sala abierta/ }).click()
    await dialogo.getByRole('button', { name: 'Cerrar la sala' }).click()
    await expect(celular.getByText('Sin conexión con la sala')).toBeVisible()
    await expect(publico.getByTestId('tarjeta-sala')).toHaveCount(0)
    expect(errores.filter((e) => !/ERR_CONNECTION|Failed to load resource/.test(e))).toEqual([])
  } finally {
    await salirSinConfirmar(app)
  }
})
