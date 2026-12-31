import { useEffect, useState } from 'react'
import { listaDeSalidas, type ListaSalidas } from '@shared/salidaAudio'

const SIN_SALIDAS: ListaSalidas = { dispositivos: [], predeterminada: null }
const REPASO_MS = 5000

/**
 * Salidas de audio conectadas; `null` hasta la primera lectura. Se releen con `devicechange` y, con
 * `vigilar` (hay un dispositivo elegido), cada 5 s por si el sistema no avisa (ADR 0048 §5).
 */
export function useDispositivos(vigilar: boolean): ListaSalidas | null {
  const [lista, setLista] = useState<ListaSalidas | null>(null)
  useEffect(() => {
    let vivo = true
    const medios = navigator.mediaDevices as MediaDevices | undefined
    const leer = (): void => {
      void Promise.resolve()
        .then(() => medios?.enumerateDevices() ?? [])
        .then(listaDeSalidas)
        .catch(() => SIN_SALIDAS)
        .then((nueva) => {
          // La misma lista no vuelve a pintar nada.
          if (vivo) setLista((v) => (JSON.stringify(v) === JSON.stringify(nueva) ? v : nueva))
        })
    }
    leer()
    medios?.addEventListener?.('devicechange', leer)
    const repaso = vigilar ? setInterval(leer, REPASO_MS) : undefined
    return () => {
      vivo = false
      medios?.removeEventListener?.('devicechange', leer)
      clearInterval(repaso)
    }
  }, [vigilar])
  return lista
}
