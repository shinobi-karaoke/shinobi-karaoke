import { useEffect, useState } from 'react'
import { ANCHO_COLA } from '@shared/config'

const maximo = (): number => Math.max(ANCHO_COLA.min, Math.floor(window.innerWidth / 2))
export const acotarAncho = (ancho: number, max = maximo()): number =>
  Math.round(Math.min(max, Math.max(ANCHO_COLA.min, ancho)))

/** Ancho del panel de control: se recuerda y nunca pasa de media ventana. */
export function useAnchoCola() {
  const [elegido, setElegido] = useState<number | null>(null)
  const [max, setMax] = useState(maximo)
  useEffect(() => {
    let vivo = true
    void window.shinobi.config?.obtener().then(
      (c) => vivo && setElegido(c.biblioteca?.ancho_cola ?? null),
      () => undefined
    )
    const medir = (): void => setMax(maximo())
    window.addEventListener('resize', medir)
    return () => {
      vivo = false
      window.removeEventListener('resize', medir)
    }
  }, [])
  return {
    ancho: acotarAncho(elegido ?? ANCHO_COLA.defecto, max),
    max,
    cambiar: setElegido,
    guardar: (ancho_cola: number | null): void => {
      setElegido(ancho_cola)
      void window.shinobi.config.actualizar({ biblioteca: { ancho_cola } }).catch(() => undefined)
    }
  }
}
