import { _electron as electron, expect, test, type Page } from '@playwright/test'
import { join } from 'node:path'
import { sembrar } from '../src/main/biblioteca/semilla'
import type { ApiShinobi } from '../src/shared/ipc'
import { abrirEditor, idSemilla } from './fixtures/editor'
import { leerCancion, leerConfig, tarjeta } from './fixtures/separacion'
import { salirSinConfirmar } from './salir'
import { crearTemporal } from './temporales'

/**
 * Salida de audio (spec 15, ADR 0048) con dos ventanas. Los dispositivos son simulados: cada equipo tiene
 * los suyos y el CI ninguno. «Silencio» sí usa el `setSinkId` de verdad.
 */

const SUENA = idSemilla(20)
const CLICS = idSemilla(17)
const PANTALLAS = JSON.stringify([
  { id: 1, label: 'Principal', bounds: { x: 0, y: 0, width: 1920, height: 1080 } },
  { id: 2, label: 'Escenario', bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
])

interface Simulada {
  __salidas: string[]
  __conectadas: string[]
}

/** Se ejecuta en cada ventana antes que la app. */
function simularDispositivos(): void {
  const w = window as unknown as Simulada
  const nombres: Record<string, string> = { a: 'Altavoces', h: 'HDMI sala', c: 'Cascos' }
  w.__salidas = []
  w.__conectadas = ['a', 'h', 'c']
  const salida = (deviceId: string, label: string, groupId: string) =>
    ({ kind: 'audiooutput', deviceId, label, groupId }) as MediaDeviceInfo
  navigator.mediaDevices.enumerateDevices = () =>
    Promise.resolve([
      salida('default', 'Default - Altavoces', 'a'),
      ...w.__conectadas.map((id) => salida(id, nombres[id]!, id))
    ])
  type Sumidero = string | { type: 'none' }
  const contexto = AudioContext.prototype as unknown as {
    setSinkId(this: AudioContext, s: Sumidero): Promise<void>
  }
  const original = contexto.setSinkId
  contexto.setSinkId = function (s) {
    w.__salidas.push(typeof s === 'string' ? s : 'silencio')
    return typeof s === 'string' ? Promise.resolve() : original.call(this, s)
  }
  HTMLMediaElement.prototype.setSinkId = function (s) {
    this.dataset.salida = s
    return Promise.resolve()
  }
}

const ultima = (p: Page) => () =>
  p.evaluate(() => (window as unknown as Simulada).__salidas.at(-1) ?? null)
const conectar = async (paginas: Page[], ids: string[]): Promise<void> => {
  for (const p of paginas) {
    await p.evaluate((lista) => {
      ;(window as unknown as Simulada).__conectadas = lista
      navigator.mediaDevices.dispatchEvent(new Event('devicechange'))
    }, ids)
  }
}
const sesion = (v: Page) =>
  v.evaluate(() => (window as unknown as { shinobi: ApiShinobi }).shinobi.sesion.estado())
/** La canción de la semilla dura 30 s: se vuelve al principio para que siga sonando. */
const reiniciar = async (v: Page): Promise<void> => {
  const entradaId = (await sesion(v)).activa!.entradaId
  await v.evaluate(
    (id) =>
      (window as unknown as { shinobi: ApiShinobi }).shinobi.sesion.transporte('reiniciar', id),
    entradaId
  )
}
const foto = (v: Page, nombre: string) =>
  v.screenshot({ path: test.info().outputPath(`${nombre}.png`) })

async function lanzar(datos: string) {
  const app = await electron.launch({
    args: ['.'],
    cwd: process.cwd(),
    env: {
      ...process.env,
      SHINOBI_DATOS: datos,
      SHINOBI_PAPELERA_PRUEBAS: join(datos, 'papelera'),
      SHINOBI_SILENCIAR_AUDIO: '1',
      SHINOBI_LRCLIB_URL: 'http://127.0.0.1:1',
      SHINOBI_PANTALLAS_SIMULADAS: PANTALLAS,
      SHINOBI_PANTALLA_COMPLETA_SIMULADA: '1'
    }
  })
  await app.context().addInitScript(simularDispositivos)
  const v = await app.firstWindow()
  await expect(v.getByRole('heading', { level: 1, name: /Biblioteca/ })).toBeVisible()
  await v.reload()
  await expect(v.getByRole('heading', { level: 1, name: /Biblioteca/ })).toBeVisible()
  return { app, v }
}

test('la salida del karaoke se fija desde la cola y se edita en silencio mientras suena', async () => {
  test.setTimeout(120_000)
  const datos = crearTemporal('salida-audio')
  await sembrar(datos)
  const { app, v } = await lanzar(datos)
  try {
    await v.getByRole('button', { name: /^Mostrar la cola/ }).click()
    const karaoke = v.getByLabel('Salida del karaoke')
    await expect(karaoke.locator('option').first()).toHaveText(
      'Predeterminada del sistema (Altavoces)'
    )
    await karaoke.selectOption({ label: 'HDMI sala' })
    await expect.poll(() => leerConfig(datos).reproductor.salida?.id).toBe('h')

    const nueva = app.waitForEvent('window')
    await v.evaluate(
      (cancionId) =>
        (window as unknown as { shinobi: ApiShinobi }).shinobi.sesion.abrir({
          pantallaId: 2,
          pantallaCompleta: false,
          inicio: { tipo: 'cancion', cancionId, donde: 'ahora' }
        }),
      SUENA
    )
    const escenario = await nueva
    await expect.poll(async () => (await sesion(v)).sesion?.fase).toBe('reproduciendo')
    expect(await ultima(escenario)()).toBe('h')

    // Cambiar a mitad no reinicia; si el dispositivo se va, vuelve a la predeterminada y luego lo retoma.
    await expect
      .poll(async () => (await sesion(v)).activa?.posicionMs ?? 0, { timeout: 15_000 })
      .toBeGreaterThan(1500)
    const antes = (await sesion(v)).activa!.posicionMs
    await karaoke.selectOption({ label: 'Cascos' })
    await expect.poll(ultima(escenario)).toBe('c')
    expect((await sesion(v)).activa!.posicionMs).toBeGreaterThanOrEqual(antes)
    await conectar([v, escenario], ['a', 'h'])
    await expect.poll(ultima(escenario)).toBe('')
    await expect(v.getByText(/Se desconectó «Cascos»\. El karaoke suena por/)).toBeVisible()
    await expect(karaoke.locator('option:checked')).toHaveText('Cascos (no conectado)')
    await foto(v, 'cola-sin-conectar')
    await conectar([v, escenario], ['a', 'h', 'c'])
    await expect.poll(ultima(escenario)).toBe('c')
    await karaoke.selectOption({ label: 'HDMI sala' })

    await reiniciar(v)

    // Bloqueado con la misma salida: el aviso deja elegir «Silencio» y abre lo pulsado.
    await v.getByRole('searchbox', { name: /^Buscar título/ }).fill('pista de clics')
    await tarjeta(v, 'Editor: pista de clics')
      .getByRole('button', { name: /^(Continuar|Revisar)/ })
      // `aria-disabled`: Playwright no lo pulsa, pero explica el bloqueo.
      .dispatchEvent('click')
    const aviso = v.getByRole('dialog', { name: /^No se puede editar mientras/ })
    await expect(aviso).toBeVisible()
    await expect(aviso.getByRole('option', { name: 'HDMI sala' })).toHaveCount(0)
    await aviso.getByLabel('Salida del editor').selectOption('silencio')
    await foto(v, 'aviso-bloqueo')
    await aviso.getByRole('button', { name: 'Editar con esta salida' }).click()

    // En silencio el tiempo corre, se marca al ritmo y se guarda, y el karaoke sigue.
    const sync = v.getByRole('button', { name: /^Sincronizar al ritmo/ })
    await expect(sync).toBeEnabled({ timeout: 20_000 })
    await expect.poll(ultima(v)).toBe('silencio')
    await sync.click()
    await expect(v.getByRole('button', { name: /^Marcar/ }).first()).toBeEnabled({
      timeout: 10_000
    })
    await v.waitForTimeout(500)
    await v.keyboard.press('Enter')
    const inicio = (): number | null => leerCancion(datos, CLICS).letra.lineas[0].inicio_ms
    await expect.poll(inicio, { timeout: 10_000 }).toBeGreaterThan(200)
    expect(inicio()).toBeLessThan(8000)
    expect((await sesion(v)).sesion?.fase).toBe('reproduciendo')
    await v.keyboard.press('Escape')

    await reiniciar(v)

    // Otro dispositivo; el del karaoke lo deja en silencio y lo dice.
    await v.getByRole('button', { name: 'Salida del editor: Silencio' }).click()
    const editor = v.getByRole('dialog').getByLabel('Salida del editor')
    await expect(editor.getByRole('option', { name: 'La misma del karaoke' })).toBeDisabled()
    await editor.selectOption({ label: 'Cascos' })
    await expect.poll(ultima(v)).toBe('c')
    await editor.selectOption({ label: 'HDMI sala' })
    await expect.poll(ultima(v)).toBe('silencio')
    await expect(v.getByText(/^El karaoke suena por esa misma salida/)).toBeVisible()
    await foto(v, 'editor-coincide')
    await editor.selectOption({ label: 'Cascos' })
    await v.keyboard.press('Escape')

    // La que suena sigue cerrada, también para main.
    await v.getByRole('button', { name: 'Biblioteca', exact: true }).first().click()
    await v.getByRole('searchbox', { name: /^Buscar título/ }).fill('Reproductor: lista')
    await v
      .getByRole('button', {
        name: 'Editar «Reproductor: lista», no disponible mientras suena en la otra pantalla'
      })
      .dispatchEvent('click')
    await expect(
      v.getByRole('dialog', { name: 'Esta canción está sonando en la otra pantalla' })
    ).toBeVisible()
    await v.getByRole('button', { name: 'Entendido' }).click()
    const rechazo = await v.evaluate(
      (id) =>
        (window as unknown as { shinobi: ApiShinobi }).shinobi.letras.abrirEdicion(id).then(
          () => 'abierta',
          (e: { codigo?: string }) => e.codigo
        ),
      SUENA
    )
    expect(rechazo).toBe('CANCION_EN_REPRODUCCION')
  } finally {
    await salirSinConfirmar(app)
  }

  // Se recuerda al reiniciar.
  const otra = await lanzar(datos)
  try {
    await otra.v.getByRole('button', { name: 'Ajustes' }).first().click()
    await expect(otra.v.getByLabel('Salida del karaoke').locator('option:checked')).toHaveText(
      'HDMI sala'
    )
    await expect(otra.v.getByLabel('Salida del editor').locator('option:checked')).toHaveText(
      'Cascos'
    )
    await otra.v.getByLabel('Salida del karaoke').scrollIntoViewIfNeeded()
    await foto(otra.v, 'ajustes')
  } finally {
    await salirSinConfirmar(otra.app)
  }
})

test('sin elegir nada no se toca la salida; el bucle da la vuelta en silencio', async () => {
  test.setTimeout(60_000)
  const datos = crearTemporal('salida-silencio')
  await sembrar(datos)
  const { app, v } = await lanzar(datos)
  try {
    await abrirEditor(v, 'Editor: lista incompleta')
    await v.keyboard.press('Space')
    await v.waitForTimeout(600)
    expect(await ultima(v)()).toBeNull()
    await v.keyboard.press('Space')

    await v.getByRole('button', { name: 'Salida del editor: La misma del karaoke' }).click()
    await v.getByRole('dialog').getByLabel('Salida del editor').selectOption('silencio')
    await foto(v, 'editor-silencio')
    await v.keyboard.press('Escape')
    await expect.poll(ultima(v)).toBe('silencio')
    await v.setViewportSize({ width: 1024, height: 640 })
    await foto(v, 'editor-1024')

    await v.getByRole('option', { name: /^Línea 1,/ }).click()
    await v.getByRole('checkbox', { name: 'Bloquear enunciado' }).click()
    const tiempo = v.getByRole('slider', { name: 'Tiempo de reproducción' })
    const leer = async () => Number(await tiempo.inputValue())
    const muestras: number[] = []
    for (let i = 0; i < 28; i++) {
      muestras.push(await leer())
      await v.waitForTimeout(200)
    }
    expect(Math.max(...muestras)).toBeGreaterThan(3000)
    expect(muestras.some((m, i) => i > 0 && m < muestras[i - 1]! - 500)).toBe(true)
  } finally {
    await salirSinConfirmar(app)
  }
})
