import { useCallback, useEffect, useRef, useState } from 'react'
import type { ProgresoVozIpc } from '@shared/ipc'

export type ProgresoEscucha = Pick<ProgresoVozIpc, 'fase' | 'valor'>

/** Un trabajo a la vez que escucha la voz de la canción, con su avance. Salir del editor lo cancela. */
export function useEscuchaVoz(cancionId: string) {
  const [progreso, setProgreso] = useState<ProgresoEscucha | null>(null)
  const ocupado = useRef(false)
  useEffect(
    () =>
      window.shinobi.voz?.alProgreso?.((p) => {
        if (ocupado.current && p.cancionId === cancionId && p.fase !== 'fin')
          setProgreso({ fase: p.fase, valor: p.valor })
      }),
    [cancionId]
  )
  useEffect(
    () => () => {
      if (ocupado.current) void window.shinobi.voz.cancelar(cancionId).catch(() => undefined)
    },
    [cancionId]
  )
  /** `false` si ya hay uno en marcha. */
  const correr = useCallback(async (trabajo: () => Promise<void>): Promise<boolean> => {
    if (ocupado.current) return false
    ocupado.current = true
    setProgreso({ fase: 'preparando', valor: null })
    try {
      await trabajo()
    } finally {
      ocupado.current = false
      setProgreso(null)
    }
    return true
  }, [])
  const cancelar = useCallback(
    () => void window.shinobi.voz.cancelar(cancionId).catch(() => undefined),
    [cancionId]
  )
  return { progreso, correr, cancelar }
}

/** Porcentaje que se enseña: solo mientras escucha. */
export const porcentaje = (p: ProgresoEscucha): number | null =>
  p.fase === 'escuchando' && p.valor !== null ? Math.floor(p.valor * 100) : null

export const codigoDe = (e: unknown): string | undefined =>
  (e as { codigo?: string } | null)?.codigo
