import { createContext, useContext, useMemo } from 'react'
import {
  SALIDA_EDITOR_PREDETERMINADA,
  salidaEfectivaEditor,
  sumideroKaraoke,
  type DispositivoAudio,
  type ListaSalidas,
  type SalidaEditor,
  type SalidaEfectivaEditor
} from '@shared/salidaAudio'

export interface SalidasAudio {
  /** `null` hasta la primera lectura. */
  lista: ListaSalidas | null
  karaoke: DispositivoAudio | null
  editor: SalidaEditor
  fijarKaraoke(salida: DispositivoAudio | null): Promise<boolean>
  fijarEditor(salida: SalidaEditor): Promise<boolean>
}

const nada = (): Promise<boolean> => Promise.resolve(false)

export const SalidaAudioContexto = createContext<SalidasAudio>({
  lista: null,
  karaoke: null,
  editor: SALIDA_EDITOR_PREDETERMINADA,
  fijarKaraoke: nada,
  fijarEditor: nada
})

export const useSalidaAudio = (): SalidasAudio => useContext(SalidaAudioContexto)

/** Por dónde suena el karaoke ahora mismo. */
export function useSumideroKaraoke(): string {
  const { karaoke, lista } = useSalidaAudio()
  return lista ? sumideroKaraoke(karaoke, lista) : ''
}

/** Por dónde suena el editor ahora mismo y, si no es por donde se eligió, por qué. */
export function useSalidaEfectivaEditor(haySesion: boolean): SalidaEfectivaEditor {
  const { karaoke, editor, lista } = useSalidaAudio()
  return useMemo(() => {
    if (lista) return salidaEfectivaEditor(editor, karaoke, lista, haySesion)
    // Aún sin lista: lo de siempre, o en silencio si hay algo elegido que todavía no se sabe dónde está.
    const deSiempre = editor.tipo === 'karaoke' && karaoke === null && !haySesion
    return { sumidero: deSiempre ? '' : null, motivo: null }
  }, [karaoke, editor, lista, haySesion])
}
