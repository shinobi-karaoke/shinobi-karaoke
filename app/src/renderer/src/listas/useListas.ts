import { useCallback, useEffect, useState } from 'react'
import type { Lista, OperacionLista } from '@shared/listas'
import { mostrarToast } from '../componentes/gestorToasts'
import { LIS } from './textos'

/** Las listas de reproducción, al día, y su única vía de cambio (ADR 0043). */
export function useListas(): {
  listas: readonly Lista[]
  /** `null` si falló (ya se ha avisado). */
  cambiar(op: OperacionLista): Promise<readonly Lista[] | null>
} {
  const [listas, setListas] = useState<readonly Lista[]>([])
  useEffect(() => {
    // Las pruebas de otras vistas montan una API sin listas.
    const api = window.shinobi.listas as typeof window.shinobi.listas | undefined
    if (!api) return
    let inicial = true
    const baja = api.alCambiar((l) => {
      inicial = false
      setListas(l)
    })
    // Un aviso que llegue antes que esta respuesta es más reciente.
    void api.obtener().then(
      (l) => inicial && setListas(l),
      () => undefined
    )
    return () => {
      inicial = false
      baja()
    }
  }, [])
  const cambiar = useCallback(async (op: OperacionLista) => {
    try {
      return await window.shinobi.listas.cambiar(op)
    } catch {
      mostrarToast({ tipo: 'error', mensaje: LIS.error })
      return null
    }
  }, [])
  return { listas, cambiar }
}
