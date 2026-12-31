import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Config } from '@shared/config'
import type { ConfigParcialRenderer } from '@shared/ipc'
import {
  SALIDA_EDITOR_PREDETERMINADA,
  type DispositivoAudio,
  type SalidaEditor
} from '@shared/salidaAudio'
import { mostrarToast } from '../componentes/gestorToasts'
import { SalidaAudioContexto, type SalidasAudio } from './contexto'
import { SAL } from './textos'
import { useDispositivos } from './useDispositivos'

interface Elegidas {
  karaoke: DispositivoAudio | null
  editor: SalidaEditor
}

/** Salidas elegidas y dispositivos conectados, para toda la ventana principal (ADR 0048). */
export function ProveedorSalidaAudio({ children }: { children: ReactNode }) {
  const [elegidas, setElegidas] = useState<Elegidas>({
    karaoke: null,
    editor: SALIDA_EDITOR_PREDETERMINADA
  })
  const { karaoke, editor } = elegidas
  const lista = useDispositivos(karaoke !== null || editor.tipo === 'dispositivo')

  useEffect(() => {
    let vivo = true
    const leer = (c: Config): void => {
      if (!vivo) return
      // `?.`: las pruebas de otras vistas usan configuraciones parciales.
      const nuevas: Elegidas = {
        karaoke: c.reproductor?.salida ?? null,
        editor: c.editor?.salida ?? SALIDA_EDITOR_PREDETERMINADA
      }
      setElegidas((v) => (JSON.stringify(v) === JSON.stringify(nuevas) ? v : nuevas))
    }
    let baja: (() => void) | undefined
    void Promise.resolve()
      .then(() => {
        baja = window.shinobi.alCambiarConfig(leer)
        return window.shinobi.config.obtener()
      })
      .then(leer)
      .catch(() => undefined)
    return () => {
      vivo = false
      baja?.()
    }
  }, [])

  const guardar = useCallback(async (parcial: ConfigParcialRenderer): Promise<boolean> => {
    try {
      const c = await window.shinobi.config.actualizar(parcial)
      setElegidas({ karaoke: c.reproductor.salida, editor: c.editor.salida })
      return true
    } catch {
      mostrarToast({ tipo: 'error', mensaje: SAL.errorGuardar })
      return false
    }
  }, [])

  const valor = useMemo<SalidasAudio>(
    () => ({
      lista,
      karaoke,
      editor,
      fijarKaraoke: (salida) => guardar({ reproductor: { salida } }),
      fijarEditor: (salida) => guardar({ editor: { salida } })
    }),
    [lista, karaoke, editor, guardar]
  )
  return <SalidaAudioContexto.Provider value={valor}>{children}</SalidaAudioContexto.Provider>
}
