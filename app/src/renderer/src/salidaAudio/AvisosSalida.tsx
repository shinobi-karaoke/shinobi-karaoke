import { useEffect, useRef } from 'react'
import { buscarDispositivo } from '@shared/salidaAudio'
import { mostrarToast } from '../componentes/gestorToasts'
import { useSalidaAudio } from './contexto'
import { nombreDe, SAL } from './textos'

interface Visto {
  clave: string
  conectado: boolean
}

/** Avisa cuando un dispositivo elegido se va o vuelve; al arrancar o al elegir otro, no (spec 15). */
export function AvisosSalida({ haySesion }: { haySesion: boolean }) {
  const { lista, karaoke, editor } = useSalidaAudio()
  const antes = useRef<{ karaoke: Visto | null; editor: Visto | null }>({
    karaoke: null,
    editor: null
  })
  useEffect(() => {
    if (!lista) return
    const revisar = (
      cual: 'karaoke' | 'editor',
      guardado: { id: string | null; etiqueta: string | null } | null
    ): void => {
      const previo = antes.current[cual]
      if (!guardado) {
        antes.current[cual] = null
        return
      }
      const clave = `${guardado.id}|${guardado.etiqueta}`
      const conectado = buscarDispositivo(guardado, lista) !== null
      antes.current[cual] = { clave, conectado }
      if (!previo || previo.clave !== clave || previo.conectado === conectado) return
      const nombre = nombreDe(guardado.etiqueta)
      const texto =
        cual === 'karaoke'
          ? conectado
            ? SAL.toast.karaokeVuelve
            : SAL.toast.karaokeFuera
          : conectado
            ? SAL.toast.editorVuelve
            : haySesion
              ? SAL.toast.editorFueraSesion
              : SAL.toast.editorFuera
      mostrarToast({ tipo: conectado ? 'exito' : 'info', mensaje: texto(nombre) })
    }
    revisar('karaoke', karaoke)
    revisar('editor', editor.tipo === 'dispositivo' ? editor : null)
  }, [lista, karaoke, editor, haySesion])
  return null
}
