import { useEffect, useMemo, useState } from 'react'
import { resumirHistorial, type EntradaHistorial, type ResumenHistorial } from '@shared/historial'

/** Lo cantado, una línea por canción y lo más reciente primero (ADR 0044). */
export function useHistorial(): readonly ResumenHistorial[] {
  const [entradas, setEntradas] = useState<readonly EntradaHistorial[]>([])
  useEffect(() => {
    // Las pruebas de otras vistas montan una API sin historial.
    const api = window.shinobi.historial as typeof window.shinobi.historial | undefined
    if (!api) return
    let inicial = true
    const baja = api.alCambiar((e) => {
      inicial = false
      setEntradas(e)
    })
    void api.obtener().then(
      (e) => inicial && setEntradas(e),
      () => undefined
    )
    return () => {
      inicial = false
      baja()
    }
  }, [])
  return useMemo(() => resumirHistorial(entradas), [entradas])
}
