import { useEffect, useState } from 'react'
import type { EstadoSala } from '@shared/sala'

/** Estado de la sala para quien organiza; `null` si está cerrada. */
export function useSala(): { estado: EstadoSala | null } {
  const [estado, setEstado] = useState<EstadoSala | null>(null)
  useEffect(() => {
    // Las pruebas de otras vistas montan una API sin sala.
    const api = window.shinobi.sala as typeof window.shinobi.sala | undefined
    if (!api) return
    let activo = true
    const baja = api.alCambiar((e) => {
      activo = false
      setEstado(e)
    })
    // Un aviso que llegue antes que esta respuesta es más reciente.
    void api.estado().then(
      (e) => activo && setEstado(e),
      () => undefined
    )
    return () => {
      activo = false
      baja()
    }
  }, [])
  return { estado }
}
