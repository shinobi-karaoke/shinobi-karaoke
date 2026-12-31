import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron, expect, test, type Page } from '@playwright/test'
import { sembrar } from '../src/main/biblioteca/semilla'
import type { ExportacionIpc, GraficosFormatoIpc } from '../src/shared/exportacion'
import type { ApiShinobi } from '../src/shared/ipc'
import { idSemilla } from './fixtures/editor'
import { carpeta, leerCancion, leerConfig, tarjeta } from './fixtures/separacion'
import { crearTemporal } from './temporales'

/**
 * Exportar con la tarjeta gráfica (ADR 0050) en la app real, con o sin tarjeta compatible: la prueba
 * pregunta qué tiene el equipo y comprueba lo que toca en cada caso.
 */
const TITULO = 'Reproductor: lista'
const FOTOGRAMAS = 72

async function abrir(nombre: string) {
  const datos = crearTemporal(nombre)
  const salida = crearTemporal(`${nombre}-salida`)
  await sembrar(datos)
  const id = idSemilla(20)
  const cancion = leerCancion(datos, id)
  cancion.metadatos.duracion_ms = 3000
  writeFileSync(join(carpeta(datos, id), 'cancion.json'), JSON.stringify(cancion, null, 2))
  const config = leerConfig(datos)
  config.instalacion.estado = 'completa'
  config.exportacion = { carpeta: salida, ancho: 640, alto: 480, fps: 24 }
  writeFileSync(join(datos, 'config.json'), JSON.stringify(config))
  const app = await electron.launch({
    args: ['.'],
    cwd: process.cwd(),
    env: { ...process.env, SHINOBI_DATOS: datos, SHINOBI_SILENCIAR_AUDIO: '1' }
  })
  return { datos, salida, id, app, v: await app.firstWindow() }
}

const exportar = (v: Page, cancionId: string, graficos: boolean): Promise<ExportacionIpc> =>
  v.evaluate(
    async ({ cancionId, graficos }) => {
      const api = (globalThis as unknown as { shinobi: ApiShinobi }).shinobi.exportacion
      const destino = await api.destinoPropuesto({ cancionId, formato: 'mkv_av1' })
      const { trabajoId } = await api.iniciar({
        cancionId,
        formato: 'mkv_av1',
        ancho: 640,
        alto: 480,
        fps: 24,
        audio: 'instrumental',
        destinoId: destino.destinoId,
        graficos
      })
      for (;;) {
        const e = (await api.estado()).find((x) => x.trabajoId === trabajoId)
        if (e?.estado === 'terminada') return e
        await new Promise((res) => setTimeout(res, 250))
      }
    },
    { cancionId, graficos }
  )

/** Compara dos videos: formato, sonido y, por fotograma, si se parece más a otro instante que al suyo. */
function comparar(a: string, b: string) {
  const codigo = `
import av, json, sys
import numpy as np
def leer(p):
    with av.open(p) as c:
        v = [(round(float(f.pts * f.time_base) * 24), f.to_ndarray(format="gray").astype("int32")) for f in c.decode(video=0)]
        q = c.streams.video[0].codec_context.codec.canonical_name, c.streams.audio[0].codec_context.name
    with av.open(p) as c:
        s = np.concatenate([f.to_ndarray().reshape(-1) for f in c.decode(audio=0)])
    return v, q, s
(va, qa, sa), (vb, qb, sb) = leer(sys.argv[1]), leer(sys.argv[2])
err = lambda x, y: float(((x - y) ** 2).mean())
fuera = [i for i in range(1, len(va) - 1) if min(err(va[i][1], vb[i - 1][1]), err(va[i][1], vb[i + 1][1])) < err(va[i][1], vb[i][1]) * 0.9]
psnr = [10 * float(np.log10(65025 / max(err(x[1], y[1]), 1e-6))) for x, y in zip(va, vb)]
print(json.dumps({"codecs": [qa, qb], "tiempos": [[i for i, _ in v] == list(range(${FOTOGRAMAS})) for v in (va, vb)],
  "fuera": fuera, "psnr": min(psnr), "sonido": bool(sa.shape == sb.shape and np.abs(sa - sb).max() < 1e-4)}))
`
  const salida = execFileSync(
    process.env.SHINOBI_UV ?? 'uv',
    ['run', '--project', resolve(process.cwd(), '..', 'worker'), 'python', '-c', codigo, a, b],
    { encoding: 'utf8' }
  )
  return JSON.parse(salida.trim().split('\n').at(-1)!)
}

test('G1, G2 y G5: con la opción, el mismo video en el mismo instante', async () => {
  test.setTimeout(240_000)
  const { datos, salida, id, app, v } = await abrir('graficos')
  try {
    const estado = await v.evaluate(async () =>
      (globalThis as unknown as { shinobi: ApiShinobi }).shinobi.exportacion.perfiles()
    )
    const mkv: GraficosFormatoIpc | undefined = estado.graficos?.mkv_av1
    expect(mkv === undefined).toBe(process.platform === 'darwin')
    test.info().annotations.push({ type: 'tarjeta', description: JSON.stringify(mkv ?? null) })

    const con = await exportar(v, id, true)
    expect(con).toMatchObject({ resultado: 'completada', fotogramas: FOTOGRAMAS })
    expect(con.graficos).toBe(mkv?.disponible ? 'en_uso' : undefined)
    // Los dos se llaman igual: se aparta este antes de crear el otro.
    const conTarjeta = join(datos, 'con.mkv')
    renameSync(join(salida, con.archivo), conTarjeta)
    const sin = await exportar(v, id, false)
    expect(sin.resultado).toBe('completada')
    expect(sin.graficos).toBeUndefined()
    const r = comparar(conTarjeta, join(salida, sin.archivo))
    expect(r).toMatchObject({
      codecs: [
        ['av1', 'opus'],
        ['av1', 'opus']
      ],
      tiempos: [true, true],
      fuera: [],
      sonido: true
    })
    expect(r.psnr).toBeGreaterThan(33)
    expect(readdirSync(salida)).toEqual([sin.archivo])
    expect(existsSync(join(datos, 'exportacion', 'en-curso.json'))).toBe(false)
  } finally {
    await app.close()
  }
})

test('la casilla dice lo que puede el equipo y se recuerda', async () => {
  test.setTimeout(120_000)
  const { datos, app, v } = await abrir('graficos-casilla')
  try {
    await v.getByRole('searchbox', { name: /^Buscar título/ }).fill(TITULO)
    await expect(async () => {
      await tarjeta(v, TITULO)
        .getByRole('button', { name: `Más acciones de «${TITULO}»` })
        .click()
      await v
        .getByRole('menuitem', { name: 'Exportar video…' })
        .dispatchEvent('click', undefined, { timeout: 2000 })
    }).toPass({ timeout: 30_000 })
    const dialogo = v.getByRole('dialog', { name: 'Exportar video' })
    await expect(dialogo.getByRole('button', { name: 'Exportar', exact: true })).toBeEnabled({
      timeout: 30_000
    })
    const casilla = dialogo.getByRole('checkbox', { name: 'Usar la tarjeta gráfica' })
    const { graficos } = await v.evaluate(async () =>
      (globalThis as unknown as { shinobi: ApiShinobi }).shinobi.exportacion.perfiles()
    )
    if (!graficos) {
      await expect(casilla).toHaveCount(0)
      return
    }
    if (graficos.mkv_av1.disponible) {
      await expect(casilla).toBeEnabled()
      await casilla.setChecked(!graficos.mkv_av1.recomendado)
      await expect
        .poll(() => leerConfig(datos).exportacion.graficos)
        .toBe(!graficos.mkv_av1.recomendado)
    } else {
      await expect(casilla).toBeDisabled()
      await expect(dialogo.getByText(/^No disponible: /)).toBeVisible()
    }
    await dialogo.getByRole('radio', { name: /^WebM/ }).click()
    if (!graficos.webm_vp9.disponible) await expect(casilla).toBeDisabled()
  } finally {
    await app.close()
  }
})
