import { estiloPredeterminado, OSCURECER_MAX, type Estilo, type FondoMedio } from '@shared/estilo'
import { aHex, canalesRgb, SUGERIDOS_LETRA } from '../../karaoke/colores'
import { deltaE76, deltaESimulado, ratio } from '../../karaoke/contraste'
import { aHsl, coloresSugeridos, deHsl, encajar, type Medida } from './componer'

/** Tema a partir de la portada (spec 11): recorte, dos tintas, oscurecer y color del barrido. Puro salvo `pintar`. */

export const ANCHO_FONDO = 1920
export const ALTO_FONDO = 1080
/** Contraste que se busca para la letra blanca, y el mínimo AA para el barrido. */
const RATIO_LETRA = 7
export const RATIO_MINIMO = 4.5
/** Por debajo, el fondo compite con la letra aunque el contraste alcance. */
const OSCURECER_MINIMO = 0.25
const PASO_OSCURECER = 0.05
const LETRA = '#FFFFFF'

export interface Encuadre {
  x: number
  y: number
  zoom: number
}
export interface Tintas {
  sombra: string
  luz: string
}

const hex = (h: number, s: number, l: number): string => aHex(deHsl(h, s, l)).toUpperCase()

/** Hasta cuatro parejas de sombra y luz con los tonos de la portada; en blanco y negro, un azul neutro. */
export function parejasDe(rgba: ArrayLike<number>): Tintas[] {
  const parejas: Tintas[] = []
  const tonos: number[] = []
  for (const { color } of coloresSugeridos(rgba)) {
    const [h, s] = aHsl(canalesRgb(color))
    if (s < 0.12 || tonos.some((t) => Math.abs(((t - h + 540) % 360) - 180) < 20)) continue
    tonos.push(h)
    parejas.push({ sombra: hex(h, Math.min(0.7, s), 0.06), luz: hex(h, Math.min(0.75, s), 0.52) })
    if (parejas.length === 3) break
  }
  parejas.push({ sombra: hex(225, 0.35, 0.06), luz: hex(225, 0.25, 0.55) })
  return parejas
}

/** Color con el que se ve `color` tras oscurecerlo (lo mismo que `brightness`). */
const oscurecido = (color: string, cuanto: number): string =>
  aHex(canalesRgb(color).map((c) => c * (1 - cuanto)))

/** Peor contraste de `color` sobre el fondo: el de su punto más claro o el de su sombra. */
export const contrasteDe = (color: string, t: Tintas, oscurecer: number): number =>
  Math.min(
    ratio(color, oscurecido(t.luz, oscurecer)),
    ratio(color, oscurecido(t.sombra, oscurecer))
  )

/** Lo justo para que la letra blanca se lea sobre la zona más clara. */
export function oscurecerPara(t: Tintas): number {
  let o = OSCURECER_MINIMO
  while (o < OSCURECER_MAX && contrasteDe(LETRA, t, o) < RATIO_LETRA) o += PASO_OSCURECER
  return Math.min(OSCURECER_MAX, Math.round(o * 100) / 100)
}

/** Color del barrido: con el tono de la portada si se lee y se distingue de la letra; si no, uno de siempre. */
export function barridoPara(t: Tintas, oscurecer: number): string {
  const [h, s] = aHsl(canalesRgb(t.luz))
  const propios = (s < 0.12 ? [] : [0, 180, 30, 330]).flatMap((giro) =>
    [0.55, 0.62, 0.7].map((l) => hex((h + giro) % 360, 0.95, l))
  )
  const candidatos = [...propios, ...SUGERIDOS_LETRA]
  const vale = (c: string): boolean =>
    contrasteDe(c, t, oscurecer) >= RATIO_MINIMO &&
    deltaE76(c, LETRA) >= 25 &&
    deltaESimulado(c, LETRA) >= 25
  return (
    candidatos.find(vale) ??
    candidatos
      .filter((c) => deltaE76(c, LETRA) >= 25)
      .sort((a, b) => contrasteDe(b, t, oscurecer) - contrasteDe(a, t, oscurecer))[0]!
  )
}

/** Luminosidad de cada punto, estirada para usar toda la escala (sin contar el 1 % de cada extremo). */
function luces(rgba: ArrayLike<number>): Float32Array {
  const n = rgba.length / 4
  const grises = new Float32Array(n)
  const cuenta = new Uint32Array(256)
  for (let i = 0; i < n; i++) {
    const g = 0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!
    grises[i] = g
    cuenta[Math.min(255, Math.round(g))]!++
  }
  const extremo = (orden: number[]): number => {
    let suma = 0
    for (const v of orden) {
      suma += cuenta[v]!
      if (suma > n / 100) return v
    }
    return orden.at(-1)!
  }
  const niveles = Array.from({ length: 256 }, (_, i) => i)
  const bajo = extremo(niveles)
  const alto = Math.max(bajo + 1, extremo([...niveles].reverse()))
  return grises.map((g) => Math.min(1, Math.max(0, (g - bajo) / (alto - bajo))))
}

/** Pasa la imagen a dos tintas, con las esquinas más oscuras. Cambia `rgba`. */
export function tintar(rgba: Uint8ClampedArray, ancho: number, alto: number, t: Tintas): void {
  const l = luces(rgba)
  const a = canalesRgb(t.sombra)
  const b = canalesRgb(t.luz)
  for (let i = 0; i < l.length; i++) {
    const x = ((i % ancho) / ancho) * 2 - 1
    const y = (Math.floor(i / ancho) / alto) * 2 - 1
    const v = l[i]! * (1 - 0.35 * Math.min(1, x * x + 0.8 * y * y))
    for (let k = 0; k < 3; k++) rgba[i * 4 + k] = a[k]! + (b[k]! - a[k]!) * v
    rgba[i * 4 + 3] = 255
  }
}

/** Franja central, donde va la letra, en fracciones del fotograma. */
const FRANJA = { x0: 0.12, x1: 0.88, y0: 0.25, y1: 0.75 }

/**
 * Encuadre con menos detalle detrás de la letra: el título de una portada son muchos bordes juntos. A igualdad,
 * el más centrado. `gris`: la imagen en pequeño, una luminosidad (0–255) por punto.
 */
export function encuadreTranquilo(gris: ArrayLike<number>, ancho: number, alto: number): Encuadre {
  const lienzo = { x: 0, y: 0, ancho: 16, alto: 9 }
  const borde = (x: number, y: number): number => {
    const i = y * ancho + x
    return Math.abs(gris[i + 1]! - gris[i]!) + Math.abs(gris[i + ancho]! - gris[i]!)
  }
  let mejor: { coste: number; e: Encuadre } | null = null
  for (let paso = 0; paso <= 10; paso++) {
    const p = paso / 10
    const e = ancho / alto < 16 / 9 ? { x: 0.5, y: p, zoom: 1 } : { x: p, y: 0.5, zoom: 1 }
    const c = encajar({ width: ancho, height: alto }, lienzo, e)
    const aX = (fx: number): number => Math.round(((fx * 16 - c.x) / c.ancho) * ancho)
    const aY = (fy: number): number => Math.round(((fy * 9 - c.y) / c.alto) * alto)
    let suma = 0
    let n = 0
    for (let y = Math.max(0, aY(FRANJA.y0)); y < Math.min(alto - 1, aY(FRANJA.y1)); y++) {
      for (let x = Math.max(0, aX(FRANJA.x0)); x < Math.min(ancho - 1, aX(FRANJA.x1)); x++) {
        suma += borde(x, y)
        n++
      }
    }
    const coste = suma / Math.max(1, n) + 2 * Math.abs(p - 0.5)
    if (!mejor || coste < mejor.coste - 1e-9) mejor = { coste, e }
  }
  return mejor!.e
}

/** Estilo del tema: el de la canción con este fondo y estos colores. */
export function estiloDePortada(
  base: Estilo | null,
  medio: Pick<FondoMedio, 'id'>,
  t: Tintas,
  oscurecer: number,
  barrido: string
): Estilo {
  const { oscurecer: _o, ...resto } = structuredClone(base ?? estiloPredeterminado())
  void _o
  return {
    ...resto,
    fondo: { tipo: 'solido', color: t.sombra },
    fondo_medio: {
      id: medio.id,
      tipo: 'imagen',
      ajuste: 'llenar',
      x: 0.5,
      y: 0.5,
      zoom: 1,
      oscurecer
    },
    letra: { ...resto.letra, color: LETRA, color_resaltado: barrido }
  }
}

/** Dibuja el fondo en el lienzo, a su tamaño: lo que se ve es lo que se guarda. */
export function pintarFondo(
  lienzo: HTMLCanvasElement,
  img: CanvasImageSource & Medida,
  e: Encuadre,
  t: Tintas
): void {
  const ctx = lienzo.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  const { width: ancho, height: alto } = lienzo
  const c = encajar(img, { x: 0, y: 0, ancho, alto }, e)
  // Un poco desenfocado: esconde el grano al ampliar y no compite con la letra.
  ctx.filter = `blur(${String(ancho / 960)}px)`
  ctx.drawImage(img, c.x, c.y, c.ancho, c.alto)
  ctx.filter = 'none'
  const datos = ctx.getImageData(0, 0, ancho, alto)
  tintar(datos.data, ancho, alto, t)
  ctx.putImageData(datos, 0, 0)
}

/** La imagen en pequeño: para sacar sus colores y su encuadre. */
export function muestrear(img: HTMLCanvasElement): { parejas: Tintas[]; encuadre: Encuadre } {
  const escala = 160 / Math.max(img.width, img.height)
  const c = document.createElement('canvas')
  c.width = Math.max(2, Math.round(img.width * escala))
  c.height = Math.max(2, Math.round(img.height * escala))
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) return { parejas: parejasDe([]), encuadre: { x: 0.5, y: 0.5, zoom: 1 } }
  ctx.drawImage(img, 0, 0, c.width, c.height)
  const { data } = ctx.getImageData(0, 0, c.width, c.height)
  const gris = Array.from(
    { length: c.width * c.height },
    (_, i) => 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!
  )
  return { parejas: parejasDe(data), encuadre: encuadreTranquilo(gris, c.width, c.height) }
}
