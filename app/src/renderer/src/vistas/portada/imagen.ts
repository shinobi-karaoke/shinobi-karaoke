import { LADO_ORIGINAL } from '@shared/portada'

/** Lee una imagen (con su orientación) y la deja en un lienzo de 1600 px de lado como mucho. */
export async function leerImagen(origen: Blob): Promise<HTMLCanvasElement> {
  const mapa = await createImageBitmap(origen)
  const escala = Math.min(1, LADO_ORIGINAL / Math.max(mapa.width, mapa.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.max(1, Math.round(mapa.width * escala))
  lienzo.height = Math.max(1, Math.round(mapa.height * escala))
  const ctx = lienzo.getContext('2d')
  if (!ctx) throw new Error('Sin lienzo')
  // Se guarda en JPEG: lo transparente queda oscuro y no negro puro al azar.
  ctx.fillStyle = '#14161f'
  ctx.fillRect(0, 0, lienzo.width, lienzo.height)
  ctx.drawImage(mapa, 0, 0, lienzo.width, lienzo.height)
  mapa.close()
  return lienzo
}

export async function leerDeUrl(url: string): Promise<HTMLCanvasElement> {
  // La política de seguridad no deja pedir `data:` con `fetch`; se decodifica aquí.
  const datos = /^data:([^;,]+);base64,(.+)$/.exec(url)
  if (datos) {
    const bytes = Uint8Array.from(atob(datos[2]!), (c) => c.charCodeAt(0))
    return leerImagen(new Blob([bytes], { type: datos[1]! }))
  }
  const r = await fetch(url)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return leerImagen(await r.blob())
}

export const urlDePortada = (hash: string): string => `shinobi-media://fondos/${hash}.jpg`
