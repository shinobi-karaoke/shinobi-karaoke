import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { conTemas } from './fixtures/temas'

/** Portada propia de punta a punta (ADR 0040): elegir, encuadrar, verla, reajustarla y quitarla. */
test('poner una portada desde la tarjeta, volver a ajustarla y quitarla', async () => {
  test.setTimeout(90_000)
  await conTemas('portada', async (v, datos) => {
    const captura = async (n: string) => {
      if (process.env.SHINOBI_CAPTURAS_SALA) {
        await v.screenshot({ path: `${process.env.SHINOBI_CAPTURAS_SALA}/${n}.png` })
      }
    }
    // Mitad roja y mitad azul, 400 × 400.
    const png = Buffer.from(
      await v.evaluate(() => {
        const c = document.createElement('canvas')
        c.width = c.height = 400
        const x = c.getContext('2d')!
        x.fillStyle = '#d02030'
        x.fillRect(0, 0, 200, 400)
        x.fillStyle = '#2040c0'
        x.fillRect(200, 0, 200, 400)
        return c.toDataURL('image/png').split(',')[1]!
      }),
      'base64'
    )
    const abrir = async () => {
      await v
        .getByRole('button', { name: /^Más acciones de «/ })
        .first()
        .click()
      await v.getByRole('menuitem', { name: 'Cambiar la portada…' }).click()
    }
    await abrir()
    const selector = v.getByRole('dialog', { name: /^Portada ·/ })
    await selector
      .locator('input[type=file]')
      .setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: png })
    const ajuste = v.getByRole('dialog', { name: 'Portada', exact: true })
    await expect(ajuste.getByRole('radio', { name: 'Cuadrada, en el centro' })).toBeChecked()
    await expect(ajuste.getByRole('radio', { name: /^(De|Combina con) la portada/ })).toHaveCount(5)
    await captura('ajuste')
    await ajuste
      .getByRole('radio', { name: /^De la portada/ })
      .first()
      .check({ force: true })
    await ajuste.getByRole('button', { name: 'Usar esta portada' }).click()
    await expect(ajuste).toHaveCount(0)
    await expect(selector.getByAltText('Portada elegida')).toBeVisible()
    // La imagen guardada: 960 × 540, con el color a los lados y la foto en el centro.
    const pixeles = await selector.getByAltText('Portada elegida').evaluate(async (img) => {
      const b = await createImageBitmap(await (await fetch((img as HTMLImageElement).src)).blob())
      const c = document.createElement('canvas')
      c.width = b.width
      c.height = b.height
      const x = c.getContext('2d')!
      x.drawImage(b, 0, 0)
      const en = (px: number) => [...x.getImageData(px, 270, 1, 1).data].slice(0, 3)
      return { medida: [b.width, b.height], lado: en(20), izquierda: en(300), derecha: en(660) }
    })
    expect(pixeles.medida).toEqual([960, 540])
    expect(pixeles.izquierda[0]).toBeGreaterThan(180)
    expect(pixeles.derecha[2]).toBeGreaterThan(170)
    expect(pixeles.lado[0]! + pixeles.lado[2]!).toBeGreaterThan(150)

    await selector.getByRole('button', { name: 'Ajustar la imagen…' }).click()
    await ajuste.getByRole('radio', { name: 'Panorámica, 16:9' }).click()
    await ajuste.locator('canvas').first().press('ArrowDown')
    await ajuste.getByRole('button', { name: 'Usar esta portada' }).click()
    await expect(ajuste).toHaveCount(0)
    await selector.getByRole('button', { name: 'Listo' }).click()
    // La tarjeta la encaja entera a lo ancho, no una esquina ampliada.
    const fondo = await v
      .locator('[style*="fondos/"]')
      .first()
      .evaluate((n) => [getComputedStyle(n).backgroundSize, getComputedStyle(n).backgroundPosition])
    expect(fondo).toEqual(['cover', '50% 50%'])
    await captura('portada-tarjeta')
    const guardada = async () => {
      for (const id of await readdir(join(datos, 'biblioteca'))) {
        // La semilla trae una canción con el JSON roto a propósito.
        const c = await readFile(join(datos, 'biblioteca', id, 'cancion.json'), 'utf8')
          .then((t) => JSON.parse(t))
          .catch(() => ({}))
        if (c.portada) return c.portada
      }
      return null
    }
    const p = await guardada()
    expect(p).toMatchObject({ formato: 'panoramica', x: 0.5 })
    expect(p.y).toBeGreaterThan(0.5)
    expect(await readdir(join(datos, 'fondos'))).toContain(`${p.imagen}.jpg`)

    await abrir()
    await selector.getByRole('button', { name: 'Quitar la portada' }).click()
    await expect(selector.getByAltText('Portada elegida')).toHaveCount(0)
    await expect.poll(guardada).toBeNull()
  })
})
