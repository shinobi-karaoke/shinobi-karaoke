import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { sembrar } from '../src/main/biblioteca/semilla'
import { lanzar, leerConfig } from './fixtures/separacion'
import { preparar } from './fixtures/separacion'
import { salirSinConfirmar } from './salir'

/** Ajustes: con qué se separó, lo que ocupa la app y vaciar las cachés (ux/08, 2026-12-27). */
test('Ajustes enseña la última separación y vacía las cachés sin tocar lo demás', async () => {
  const env = preparar('ajustes-motor', { segundos: 1, pasos: 2 })
  await sembrar(env.datos)
  const cache = join(env.datos, 'runtime', 'cache-uv')
  const modelo = join(env.datos, 'modelos', 'prueba.ckpt')
  mkdirSync(cache, { recursive: true })
  mkdirSync(join(env.datos, 'modelos'), { recursive: true })
  writeFileSync(join(cache, 'descarga.bin'), Buffer.alloc(30_000_000))
  writeFileSync(modelo, Buffer.alloc(5_000_000))
  const config = leerConfig(env.datos)
  config.separacion.ultima = { fecha: new Date().toISOString(), dispositivo: 'cuda', segundos: 28 }
  writeFileSync(join(env.datos, 'config.json'), JSON.stringify(config))
  const app = await lanzar(env)
  try {
    const v = await app.firstWindow()
    await v.getByRole('button', { name: /^Ajustes/ }).click()
    await expect(
      v.getByText('La última separación usó la tarjeta gráfica NVIDIA y tardó 28 segundos.')
    ).toBeVisible()
    const uso = v.getByText(/^La app ocupa además/)
    await expect(uso).toContainText('modelos 5 MB')
    const vaciar = v.getByRole('button', { name: 'Vaciar las cachés' })
    await vaciar.scrollIntoViewIfNeeded()
    await v.screenshot({ path: test.info().outputPath('ajustes.png') })
    await vaciar.click()
    await expect(v.getByText(/^Cachés vaciadas/)).toBeVisible()
    expect(existsSync(cache)).toBe(false)
    expect(existsSync(modelo)).toBe(true)
  } finally {
    await salirSinConfirmar(app)
  }
})
