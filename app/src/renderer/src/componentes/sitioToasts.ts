/** Esquinas para los avisos, por orden de preferencia (sistema visual, «Notificación flotante»). */
export const SITIOS = ['abajo-derecha', 'abajo-izquierda', 'arriba-derecha'] as const
export type Sitio = (typeof SITIOS)[number]

export interface Caja {
  left: number
  top: number
  right: number
  bottom: number
}

/** Igual que `.toasts`: `--e-5` y la barra superior más `--e-3`. */
const MARGEN = 24
const BAJO_LA_BARRA = 72

function cajaEn(sitio: Sitio, ancho: number, alto: number, ventana: Caja): Caja {
  const left = sitio === 'abajo-izquierda' ? MARGEN : ventana.right - MARGEN - ancho
  const top = sitio === 'arriba-derecha' ? BAJO_LA_BARRA : ventana.bottom - MARGEN - alto
  return { left, top, right: left + ancho, bottom: top + alto }
}

const seTocan = (a: Caja, b: Caja): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** La primera esquina que no tapa ningún botón; si todas tapan alguno, la de siempre. */
export function sitioLibre(ancho: number, alto: number, ventana: Caja, botones: Caja[]): Sitio {
  return (
    SITIOS.find((s) => {
      const caja = cajaEn(s, ancho, alto, ventana)
      return !botones.some((b) => seTocan(caja, b))
    }) ?? SITIOS[0]
  )
}

/**
 * Se aparta de los botones principales y de los que tienen al lado («Cancelar», «Atrás»): son los que
 * cierran un paso. Las tarjetas y listas se pueden desplazar, así que no cuentan.
 */
export function elegirSitio(contenedor: HTMLElement): Sitio {
  const botones = new Set<Element>()
  for (const p of document.querySelectorAll('[data-variante="primario"]')) {
    if (contenedor.contains(p)) continue
    for (const b of p.parentElement?.querySelectorAll('button') ?? [p]) botones.add(b)
  }
  const cajas = [...botones].map((b) => b.getBoundingClientRect()).filter((c) => c.width > 0)
  const { width, height } = contenedor.getBoundingClientRect()
  const ventana = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
  return sitioLibre(width, height, ventana, cajas)
}
