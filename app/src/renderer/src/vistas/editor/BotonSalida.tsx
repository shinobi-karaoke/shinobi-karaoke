import { useRef, useState } from 'react'
import { Headphones, VolumeOff } from 'lucide-react'
import { BotonIcono } from '../../componentes/BotonIcono'
import { Popover } from '../../componentes/Popover'
import { useSalidaAudio, useSalidaEfectivaEditor } from '../../salidaAudio/contexto'
import { SelectorSalidaEditor } from '../../salidaAudio/SelectorSalida'
import { nombreDe, SAL } from '../../salidaAudio/textos'

/** Salida de audio del editor, en el transporte (spec 15). */
export function BotonSalida({ haySesion, fallo }: { haySesion: boolean; fallo: boolean }) {
  const ancla = useRef<HTMLButtonElement>(null)
  const [abierto, setAbierto] = useState(false)
  const { editor } = useSalidaAudio()
  const { sumidero } = useSalidaEfectivaEditor(haySesion)
  const nombre =
    editor.tipo === 'silencio'
      ? SAL.silencio
      : editor.tipo === 'karaoke'
        ? SAL.misma
        : nombreDe(editor.etiqueta)
  return (
    <>
      <BotonIcono
        ref={ancla}
        icono={sumidero === null || fallo ? VolumeOff : Headphones}
        etiqueta={SAL.boton(nombre)}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        ocultarTooltip={abierto}
        onClick={() => setAbierto((v) => !v)}
      />
      <Popover
        abierto={abierto}
        ancla={ancla}
        etiqueta={SAL.editor}
        alCerrar={() => setAbierto(false)}
      >
        <SelectorSalidaEditor
          haySesion={haySesion}
          sinMisma={haySesion}
          fallo={fallo}
          ayuda={SAL.editorAyuda}
        />
      </Popover>
    </>
  )
}
