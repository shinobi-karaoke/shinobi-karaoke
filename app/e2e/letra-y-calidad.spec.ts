import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { sembrar } from '../src/main/biblioteca/semilla'
import type { ApiShinobi } from '../src/shared/ipc'
import { huellaCalidad } from '../src/shared/calidad'
import { colorDeParte } from '../src/shared/reparto'
import type { Cancion, Letra } from '../src/shared'
import { abrirEditor, idSemilla, lanzar } from './fixtures/editor'
import { leerCancion, leerConfig, tarjeta } from './fixtures/separacion'
import { crearTemporal } from './temporales'

/**
 * Letra completa, coros de apoyo, nota y partes (docs/ux/06, ADR 0049), en una canción de un solo cantante.
 * Las respuestas del modelo son fijas: lo demás (guardado, sonido y pantalla) es el de verdad.
 */

const ID = idSemilla(51)
const TITULO = 'Reparto: un cantante con coros'
const linea = (id: string, texto: string, inicio_ms: number, fin_ms: number) => ({
  id,
  tipo: 'linea',
  texto,
  inicio_ms,
  fin_ms,
  palabras: null
})
const LETRA = {
  origen: 'manual',
  lrclib_id: null,
  offset_ms: 0,
  lineas: [
    linea('u1', 'Enciende el farol la nieve', 2000, 4000),
    linea('u2', 'Callan los pasos (los pasos)', 4500, 7500),
    linea('u3', 'Vuelve la luna de papel', 12_000, 14_000),
    linea('u4', 'Sube el humo de las casas', 15_000, 17_000),
    linea('u5', 'Nadie cierra la ventana', 18_000, 19_000),
    linea('u6', 'Vuelve la luna de papel', 20_000, 21_500),
    linea('u7', 'Sube el humo de las casas', 22_000, 23_500)
  ],
  voz_sin_letra: [
    { desde_ms: 8000, hasta_ms: 11_000 },
    { desde_ms: 24_000, hasta_ms: 26_000 }
  ]
}

const letraEnDisco = (datos: string): Letra => (leerCancion(datos, ID) as unknown as Cancion).letra!
const fila = (v: Page, texto: string) => v.locator('[role="option"]').filter({ hasText: texto })

async function conCancion(
  nombre: string,
  prueba: (v: Page, datos: string, app: ElectronApplication) => Promise<void>,
  conNota = false
): Promise<void> {
  const datos = crearTemporal(nombre)
  await sembrar(datos, { reparto: true })
  const cancion = leerCancion(datos, ID) as unknown as Cancion
  const letra = LETRA as unknown as Letra
  writeFileSync(
    join(datos, 'biblioteca', ID, 'cancion.json'),
    JSON.stringify({
      ...cancion,
      letra,
      ...(conNota && {
        calidad: {
          nota: 'repasar',
          tramos: [{ desde_ms: 12_000, hasta_ms: 14_000 }],
          palabras: [
            { ms: 13_400, escrita: 'papel', oida: 'Cartel.' },
            { ms: 15_300, escrita: 'humo', oida: 'zumo' }
          ],
          segunda_escucha: false,
          huella: huellaCalidad(letra),
          fecha: '2026-12-31T00:00:00.000Z'
        }
      })
    })
  )
  const app = await lanzar(datos)
  try {
    const v = await app.firstWindow()
    // Un control que no está falla en su línea, antes que la prueba entera.
    v.setDefaultTimeout(8000)
    await app.evaluate(({ ipcMain }) => {
      const responder = (canal: string, valor: unknown) => {
        ipcMain.removeHandler(canal)
        ipcMain.handle(canal, () => ({ ok: true, valor }))
      }
      responder('funciones:estado', {
        instaladas: ['separar', 'sincronizar', 'transcribir'],
        pendientes: [],
        actual: null,
        error: null,
        ramBytes: 16e9,
        gpu: null,
        espacioLibre: 100e9
      })
      responder('voz:completar', [
        [
          {
            texto: 'Baja la calle despacio',
            inicio_ms: 8100,
            fin_ms: 10_800,
            confianza: 0.7,
            palabras: [null, null, null, null]
          }
        ],
        []
      ])
    })
    await prueba(v, datos, app)
  } finally {
    await app.close().catch(() => undefined)
  }
}

/** La fila elegida de la lista; los desplegables también tienen opciones. */
const elegida = (v: Page) => v.locator('[role="option"][data-principal]')
const seccion = (v: Page, titulo: string) => v.getByRole('region', { name: titulo })
const abrirFunciones = (v: Page) => v.getByRole('radio', { name: 'Funciones' }).click()

test('L1–L3: escribe lo que falta, se corrige, se añade como coro y se deshace', async () => {
  await conCancion('letra-falta', async (v, datos) => {
    await abrirEditor(v, TITULO)
    await abrirFunciones(v)
    const s = seccion(v, 'Voz sin letra')
    await expect(s).toContainText('Se canta en 2 sitios que la letra no trae.')
    await expect(v.locator('[data-hueco-voz]')).toHaveCount(2)
    await s.getByRole('button', { name: 'Escribir lo que falta' }).click()
    await expect(s).toContainText('No se entendió ninguna palabra.')

    const antes = letraEnDisco(datos).lineas
    const campo = s.getByLabel('Letra oída en 0:08')
    await campo.fill('Baja la calle despacito')
    await s.getByRole('button', { name: 'Como coro' }).click()
    await expect(s).toContainText('Se canta en 1 sitio que la letra no trae.')
    await expect
      .poll(() => letraEnDisco(datos).lineas.map((l) => l.texto), { timeout: 10_000 })
      .toEqual([
        'Enciende el farol la nieve',
        'Callan los pasos (los pasos)',
        'Baja la calle despacito',
        'Vuelve la luna de papel',
        'Sube el humo de las casas',
        'Nadie cierra la ventana',
        'Vuelve la luna de papel',
        'Sube el humo de las casas'
      ])
    const nueva = letraEnDisco(datos).lineas[2]!
    expect(nueva).toMatchObject({ parte: 'coro', inicio_ms: 8100, fin_ms: 10_800 })
    expect(letraEnDisco(datos).lineas.filter((l) => l.id !== nueva.id)).toEqual(antes)

    // Deshacer la quita también del archivo; la propuesta vuelve.
    await v.keyboard.press('Control+z')
    await expect.poll(() => letraEnDisco(datos).lineas, { timeout: 10_000 }).toEqual(antes)
    await expect(campo).toBeVisible()

    // Descartar los dos tramos vacía la sección, también en el archivo.
    await s.getByRole('button', { name: 'Descartar', exact: true }).first().click()
    await s.getByRole('button', { name: 'Descartar el tramo de 0:24 a 0:26' }).click()
    await expect(s).toHaveCount(0)
    await expect.poll(() => letraEnDisco(datos).voz_sin_letra, { timeout: 10_000 }).toBeUndefined()
  })
})

test('L4: palabras de coro dentro de una línea: se marcan, se ven y siguen a su texto', async () => {
  await conCancion('letra-apoyo', async (v, datos) => {
    await abrirEditor(v, TITULO)
    await abrirFunciones(v)
    await expect(v.getByText('1 línea lleva algo entre paréntesis')).toBeVisible()
    expect(letraEnDisco(datos).lineas[1]).not.toHaveProperty('palabras_coro')

    await fila(v, 'Callan los pasos').click()
    await v.getByRole('radio', { name: 'Sincronía' }).click()
    await v.getByRole('button', { name: 'Palabras de coro…' }).click()
    const dialogo = v.getByRole('dialog', { name: 'Palabras de coro' })
    await dialogo.getByRole('button', { name: 'Lo que va entre paréntesis' }).click()
    await expect(dialogo.locator('[aria-pressed="true"]')).toHaveCount(2)
    await dialogo.getByRole('button', { name: 'Aplicar' }).click()
    await expect
      .poll(() => letraEnDisco(datos).lineas[1]!.palabras_coro, { timeout: 10_000 })
      .toEqual([[3, 5]])
    // Sin zonas ni insignias: sigue siendo una canción de un cantante.
    await expect(fila(v, 'Callan los pasos').locator('em')).toHaveCount(2)
    const previa = v.locator('[data-apoyo]')
    await expect(previa.first()).toBeAttached()

    // Mover la línea lleva la marca con el texto.
    await fila(v, 'Callan los pasos').click()
    await v.keyboard.press('Alt+Shift+ArrowDown')
    await expect
      .poll(() => letraEnDisco(datos).lineas.map((l) => l.palabras_coro ?? null), {
        timeout: 10_000
      })
      .toEqual([null, null, [[3, 5]], null, null, null, null])
  })
})

test('L5: la nota se ve en la Biblioteca, se filtra y caduca al cambiar un tiempo', async () => {
  await conCancion(
    'letra-nota',
    async (v) => {
      await expect(tarjeta(v, TITULO)).toContainText('Para repasar · menos de 1 minuto')
      const menu = v.getByRole('button', { name: /^Calidad/ })
      await menu.click()
      await v.getByRole('menuitemradio', { name: 'Para revisar', exact: true }).click()
      await expect(v.getByText('Aquí no hay canciones con esa nota.')).toBeVisible()
      await menu.click()
      await v.getByRole('menuitemradio', { name: 'Para repasar' }).click()
      await expect(v.locator('[data-tarjeta]')).toHaveCount(1)
      await menu.click()
      await v.getByRole('menuitemradio', { name: 'Todas las notas' }).click()
      await menu.click()
      await v.getByRole('menuitemradio', { name: 'Primero las que hay que revisar' }).click()
      await expect(v.locator('[data-tarjeta]').first()).toHaveAttribute('data-tarjeta', ID)

      await abrirEditor(v, TITULO)
      await abrirFunciones(v)
      const s = seccion(v, 'Nota de calidad')
      await expect(s).toContainText('Para repasar · Conviene escuchar menos de 1 minuto.')
      await expect(s.getByRole('button', { name: 'Escuchar desde 0:12' })).toBeVisible()
      await expect(s).toContainText('Calculada solo con la confianza de la sincronía.')
      await fila(v, 'Nadie cierra').click()
      await v.keyboard.press('Alt+ArrowRight')
      await v.getByRole('radio', { name: 'Sincronía' }).click()
      await v.getByRole('button', { name: /Borrar tiempo/ }).click()
      await abrirFunciones(v)
      await expect(s).toContainText('La letra ha cambiado desde la última nota.')
    },
    true
  )
})

test('L7: las palabras dudosas se cambian por lo oído o se dan por buenas sin perder la nota', async () => {
  await conCancion(
    'letra-dudosas',
    async (v, datos) => {
      await abrirEditor(v, TITULO)
      await abrirFunciones(v)
      const s = seccion(v, 'Nota de calidad')
      const enDisco = () => {
        const c = leerCancion(datos, ID) as unknown as Cancion
        return {
          texto: c.letra!.lineas[2]!.texto,
          otra: c.letra!.lineas[5]!.texto,
          palabras: c.calidad?.palabras?.map((p) => p.escrita) ?? [],
          vigente: c.calidad?.huella === huellaCalidad(c.letra!)
        }
      }
      const cambiada = {
        texto: 'Vuelve la luna de cartel',
        otra: 'Vuelve la luna de papel',
        vigente: true
      }
      await s.getByRole('button', { name: 'Usar «cartel»' }).click()
      await expect(fila(v, 'Vuelve la luna de cartel')).toHaveCount(1)
      await expect(s.getByRole('button', { name: 'Usar «cartel»' })).toHaveCount(0)
      await expect(s).toContainText('Para repasar')
      await expect.poll(enDisco, { timeout: 10_000 }).toEqual({ ...cambiada, palabras: ['humo'] })
      expect(leerCancion(datos, ID).letra.lineas[2]).toMatchObject({
        inicio_ms: 12_000,
        fin_ms: 14_000
      })

      // Deshacer recupera la palabra y su aviso, también en el disco.
      await v.getByTestId('toast').getByRole('button', { name: 'Deshacer' }).click()
      await expect(s.getByRole('button', { name: 'Usar «cartel»' })).toBeVisible()
      await expect
        .poll(enDisco, { timeout: 10_000 })
        .toEqual({ ...cambiada, texto: cambiada.otra, palabras: ['papel', 'humo'] })

      await s.getByRole('button', { name: '«papel» está bien escrita' }).click()
      await s.getByRole('button', { name: '«humo» está bien escrita' }).click()
      await expect(s).not.toContainText('Comprueba estas palabras')
      await expect
        .poll(enDisco, { timeout: 10_000 })
        .toEqual({ ...cambiada, texto: cambiada.otra, palabras: [] })
      await v.getByRole('button', { name: 'Biblioteca', exact: true }).click()
      await expect(tarjeta(v, TITULO)).toContainText('Para repasar')
    },
    true
  )
})

test('L6: partes de la canción: a mano, sugeridas y saltar a una', async () => {
  await conCancion('letra-partes', async (v, datos) => {
    await abrirEditor(v, TITULO)
    await fila(v, 'Enciende el farol').click()
    await v.getByLabel('Aquí empieza').selectOption('estrofa')
    await expect(v.getByRole('option', { name: /^Estrofa\. Línea 1/ })).toBeVisible()
    await abrirFunciones(v)
    const s = seccion(v, 'Partes de la canción')
    await s.getByRole('button', { name: 'Sugerir por los versos repetidos' }).click()
    await expect
      .poll(() => letraEnDisco(datos).lineas.map((l) => l.seccion ?? null), { timeout: 10_000 })
      .toEqual(['estrofa', null, 'estribillo', null, 'estrofa', 'estribillo', null])
    await s.getByRole('button', { name: 'Ir a Estrofa 2' }).click()
    await expect(elegida(v)).toContainText('Nadie cierra')
    await v.locator('button[data-seccion="u1"]').click()
    await expect(elegida(v)).toContainText('Enciende el farol')
  })
})

/** Píxeles del color dado (± 40 por canal: el amarillo de la voz principal queda fuera) en los fotogramas pedidos. */
function pixeles(archivo: string, color: string, fotogramas: number[]): number[] {
  const codigo = [
    'import av, json, sys',
    'quiero = json.loads(sys.argv[3]); r = {}',
    'c = [int(sys.argv[2][i:i + 2], 16) for i in (1, 3, 5)]',
    'for i, f in enumerate(av.open(sys.argv[1]).decode(video=0)):',
    '    if i in quiero:',
    '        r[i] = int((abs(f.to_ndarray(format="rgb24").astype("int16") - c).max(-1) < 40).sum())',
    '    if i >= max(quiero): break',
    'print(json.dumps([r[i] for i in quiero]))'
  ].join('\n')
  const salida = execFileSync(
    process.env.SHINOBI_UV ?? 'uv',
    [
      ...['run', '--project', resolve(process.cwd(), '..', 'worker'), 'python', '-c', codigo],
      ...[archivo, color, JSON.stringify(fotogramas)]
    ],
    { encoding: 'utf8' }
  )
  return JSON.parse(salida.trim().split('\n').at(-1)!)
}

test('L4: en el video, las palabras de coro se llenan con el color del Coro', async () => {
  test.setTimeout(200_000)
  const datos = crearTemporal('letra-video')
  const salida = crearTemporal('letra-video-salida')
  await sembrar(datos, { reparto: true })
  const cancion = leerCancion(datos, ID) as unknown as Cancion
  cancion.metadatos.duracion_ms = 8000
  const letra = structuredClone(LETRA) as unknown as Letra
  letra.lineas = letra.lineas.slice(0, 2)
  letra.lineas[1]!.palabras_coro = [[3, 5]]
  delete letra.voz_sin_letra
  writeFileSync(
    join(datos, 'biblioteca', ID, 'cancion.json'),
    JSON.stringify({ ...cancion, letra })
  )
  const config = leerConfig(datos)
  config.instalacion.estado = 'completa'
  config.exportacion = { carpeta: salida }
  writeFileSync(join(datos, 'config.json'), JSON.stringify(config))
  const app = await lanzar(datos)
  try {
    const v = await app.firstWindow()
    const archivo = await v.evaluate(async (cancionId) => {
      const api = (globalThis as unknown as { shinobi: ApiShinobi }).shinobi.exportacion
      const { destinoId } = await api.destinoPropuesto({ cancionId, formato: 'mkv_av1' })
      const pedido = { formato: 'mkv_av1', ancho: 640, alto: 480, fps: 24 } as const
      const { trabajoId } = await api.iniciar({
        ...pedido,
        cancionId,
        audio: 'instrumental',
        destinoId
      })
      for (;;) {
        const e = (await api.estado()).find((x) => x.trabajoId === trabajoId)
        if (e?.estado === 'terminada') return e.archivo
        await new Promise((r) => setTimeout(r, 250))
      }
    }, ID)
    // A los 5,5 s canta la voz principal; a los 7,4 s ya han pasado las palabras de coro.
    const color = colorDeParte(cancion.estilo, 'coro')
    const [antes, despues] = pixeles(join(salida, archivo), color, [132, 177])
    // Los bordes suavizados del amarillo dejan unos pocos píxeles parecidos.
    expect(antes!).toBeLessThan(100)
    expect(despues!).toBeGreaterThan(5 * antes! + 100)
  } finally {
    await app.close().catch(() => undefined)
  }
})
