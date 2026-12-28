import { useLayoutEffect, type RefObject } from 'react'

const MINIMO_PX = 192
/** Hueco bajo los botones. */
const MARGEN_PX = 24

/**
 * Da al cuadro de letra el alto que deja libre el resto de la vista, para que los botones de debajo
 * queden a la vista. Los avisos aparecen y desaparecen, así que se mide en lugar de restar una cifra.
 */
export function useAltoLibre(ref: RefObject<HTMLTextAreaElement | null>): void {
  useLayoutEffect(() => {
    const area = ref.current
    const vista = area?.closest<HTMLElement>('[data-vista-letra]')
    if (!area || !vista || typeof ResizeObserver === 'undefined') return
    const ajustar = (): void => {
      const a = area.getBoundingClientRect()
      const arriba = a.top + (document.scrollingElement?.scrollTop ?? 0)
      const debajo = vista.getBoundingClientRect().bottom - a.bottom
      const alto = Math.max(MINIMO_PX, Math.floor(innerHeight - arriba - debajo - MARGEN_PX))
      if (Math.abs(alto - a.height) >= 1) area.style.height = `${alto}px`
    }
    ajustar()
    const o = new ResizeObserver(ajustar)
    o.observe(vista)
    window.addEventListener('resize', ajustar)
    return () => {
      o.disconnect()
      window.removeEventListener('resize', ajustar)
    }
  }, [ref])
}
