import { useCallback, useEffect, useState } from 'react'
import type { EstadoFuncionesIpc } from '@shared/ipc'

/** Estado vivo de las funciones opcionales. `null` mientras se lee o si no está disponible. */
export function useFunciones(): { estado: EstadoFuncionesIpc | null; releer: () => Promise<void> } {
  const [estado, setEstado] = useState<EstadoFuncionesIpc | null>(null)
  const releer = useCallback(async () => {
    // Las pruebas de otras vistas no traen esta API.
    const e = await window.shinobi.funciones?.estado().catch(() => null)
    if (e) setEstado(e)
  }, [])
  useEffect(() => {
    const api = window.shinobi.funciones
    if (!api) return
    let activo = true
    let hayEvento = false
    const baja = api.alCambiar((e) => {
      hayEvento = true
      setEstado(e)
    })
    api.estado().then(
      (e) => activo && !hayEvento && setEstado(e),
      () => undefined
    )
    return () => {
      activo = false
      baja()
    }
  }, [])
  return { estado, releer }
}
