import { useEffect, useState } from 'react'
import type { ConfigReproductor } from '@shared/config'
import type { ApiReproductor } from '@shared/ipc'
import { sumideroKaraoke, type DispositivoAudio } from '@shared/salidaAudio'
import { useDispositivos } from '../salidaAudio/useDispositivos'

/**
 * Salida del karaoke en la otra pantalla (ADR 0048). `null` mientras no se sabe, para no empezar por
 * otra; sin nada elegido, la predeterminada desde el principio. Los avisos los da la principal.
 */
export function useSalidaSecundaria(api: ApiReproductor): string | null {
  const [elegida, setElegida] = useState<DispositivoAudio | null | undefined>(undefined)
  const lista = useDispositivos(elegida != null)
  useEffect(() => {
    let vivo = true
    const recibir = (r: Partial<ConfigReproductor>): void => {
      if (!vivo) return
      const nueva = r.salida ?? null
      setElegida((v) => (JSON.stringify(v) === JSON.stringify(nueva) ? v : nueva))
    }
    const baja = api.alPreferencias(recibir)
    void api.sesion.preferencias().then(recibir, () => recibir({}))
    return () => {
      vivo = false
      baja()
    }
  }, [api])
  if (elegida === null) return ''
  return elegida && lista ? sumideroKaraoke(elegida, lista) : null
}
