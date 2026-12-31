import type { AjustePortada } from '@shared/portada'

/** Composición de la portada (ADR 0040): lo que se ve al ajustar es lo que se guarda. */

export interface Medida {
  width: number
  height: number
}
export interface Caja {
  x: number
  y: number
  ancho: number
  alto: number
}

/** Hueco de la imagen en un lienzo 16:9: todo, o el cuadrado del centro. */
export function ventanaDe(formato: AjustePortada['formato'], ancho: number, alto: number): Caja {
  const lado = Math.min(ancho, alto)
  return formato === 'panoramica'
    ? { x: 0, y: 0, ancho, alto }
    : { x: (ancho - lado) / 2, y: (alto - lado) / 2, ancho: lado, alto: lado }
}

/** Dónde se dibuja la imagen entera para que cubra el hueco con ese encuadre. Nunca deja huecos. */
export function encajar(img: Medida, v: Caja, a: Pick<AjustePortada, 'x' | 'y' | 'zoom'>): Caja {
  const escala = Math.max(v.ancho / img.width, v.alto / img.height) * a.zoom
  const ancho = img.width * escala
  const alto = img.height * escala
  return { x: v.x - (ancho - v.ancho) * a.x, y: v.y - (alto - v.alto) * a.y, ancho, alto }
}

/** Encuadre tras arrastrar `dx`, `dy` píxeles del lienzo. */
export function mover(
  img: Medida,
  v: Caja,
  a: AjustePortada,
  dx: number,
  dy: number
): AjustePortada {
  const caja = encajar(img, v, a)
  const eje = (actual: number, sobra: number, d: number): number =>
    sobra < 1 ? actual : Math.min(1, Math.max(0, actual - d / sobra))
  return {
    ...a,
    x: eje(a.x, caja.ancho - v.ancho, dx),
    y: eje(a.y, caja.alto - v.alto, dy)
  }
}

export function dibujarPortada(
  lienzo: HTMLCanvasElement,
  img: CanvasImageSource & Medida,
  a: AjustePortada
): void {
  const ctx = lienzo.getContext('2d')
  if (!ctx) return
  const { width: w, height: h } = lienzo
  ctx.clearRect(0, 0, w, h)
  if (a.formato === 'cuadrada') {
    if (a.fondo === 'difuminado') {
      const f = encajar(img, { x: 0, y: 0, ancho: w, alto: h }, { x: 0.5, y: 0.5, zoom: 1.2 })
      ctx.filter = `blur(${Math.round(w / 32)}px) brightness(0.7)`
      ctx.drawImage(img, f.x, f.y, f.ancho, f.alto)
      ctx.filter = 'none'
    } else {
      ctx.fillStyle = a.fondo
      ctx.fillRect(0, 0, w, h)
    }
  }
  const v = ventanaDe(a.formato, w, h)
  const c = encajar(img, v, a)
  ctx.save()
  ctx.beginPath()
  ctx.rect(v.x, v.y, v.ancho, v.alto)
  ctx.clip()
  ctx.drawImage(img, c.x, c.y, c.ancho, c.alto)
  ctx.restore()
}

export async function aJpeg(lienzo: HTMLCanvasElement, calidad: number): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, 'image/jpeg', calidad))
  if (!blob) throw new Error('No se pudo preparar la imagen')
  return new Uint8Array(await blob.arrayBuffer())
}

// --- Colores sugeridos ---------------------------------------------------------------------------------

type Rgb = [number, number, number]
export interface ColorSugerido {
  color: string
  origen: 'portada' | 'combina'
}

const hex = (c: Rgb): string =>
  `#${c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`
const distancia = (a: Rgb, b: Rgb): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

export function aHsl(c: Rgb): Rgb {
  const [r, g, b] = c.map((n) => n / 255) as Rgb
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const l = (max + min) / 2
  if (d === 0) return [0, 0, l]
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l]
}

export function deHsl(h: number, s: number, l: number): Rgb {
  const f = (n: number): number => {
    const k = (n + h / 30) % 12
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  }
  return [f(0), f(8), f(4)]
}

/** Cinco colores para los lados: hasta tres de la imagen y el resto, tonos que combinan con el más vivo. */
export function coloresSugeridos(rgba: ArrayLike<number>): ColorSugerido[] {
  const grupos = new Map<number, [number, number, number, number]>()
  for (let i = 0; i < rgba.length; i += 4) {
    const [r, g, b] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!]
    const clave = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
    const s = grupos.get(clave) ?? [0, 0, 0, 0]
    grupos.set(clave, [s[0] + r, s[1] + g, s[2] + b, s[3] + 1])
  }
  // Un color vivo pesa más que un gris con los mismos píxeles.
  const presentes = [...grupos.values()]
    .map(([r, g, b, n]) => {
      const c: Rgb = [r / n, g / n, b / n]
      return { c, peso: n * (1 + (3 * (Math.max(...c) - Math.min(...c))) / 255) }
    })
    .sort((a, b) => b.peso - a.peso)
  const elegidos: { c: Rgb; origen: ColorSugerido['origen'] }[] = []
  const poner = (c: Rgb, origen: ColorSugerido['origen'], minimo: number): void => {
    if (elegidos.length < 5 && elegidos.every((e) => distancia(e.c, c) >= minimo)) {
      elegidos.push({ c, origen })
    }
  }
  for (const { c } of presentes) {
    if (elegidos.length === 3) break
    poner(c, 'portada', 48)
  }
  const viva = [...presentes].sort((a, b) => b.peso * aHsl(b.c)[1] - a.peso * aHsl(a.c)[1])[0]
  const [h, s] = aHsl(viva?.c ?? [40, 44, 60])
  for (const l of [0.16, 0.24, 0.34]) {
    if (elegidos.length < 4) poner(deHsl(h, Math.min(s, 0.55), l), 'combina', 30)
  }
  const giros = [
    [180, 0.3],
    [180, 0.45],
    [30, 0.35],
    [330, 0.35],
    [150, 0.6],
    [210, 0.75],
    [0, 0.85],
    [0, 0.08],
    [60, 0.5]
  ] as const
  for (const [giro, l] of giros) {
    poner(deHsl((h + giro) % 360, Math.max(Math.min(s, 0.55), 0.12), l), 'combina', 30)
  }
  return elegidos.map(({ c, origen }) => ({ color: hex(c), origen }))
}
