import { useState } from 'react'
import type { SalidaEditor } from '@shared/salidaAudio'
import { Boton } from '../componentes/Boton'
import { Dialogo } from '../componentes/Dialogo'
import { useSalidaAudio } from '../salidaAudio/contexto'
import { ElegirOtraSalida } from '../salidaAudio/SelectorSalida'
import { EDI_BLOQUEO, EDI_SONANDO } from './textos'

interface Props {
  abierto: boolean
  /** «Entendido» y Esc: el foco vuelve al elemento que abrió el diálogo. */
  alCerrar: () => void
  /** El editor ya tiene otra salida: se puede editar. */
  alCambiar: () => void
  /** «Cerrar el reproductor…»: cierra este diálogo y sigue la vía normal de cierre. */
  alCerrarReproductor: () => void
}

/** `edi.bloqueo` (specs 06 y 15): el mismo aviso para todos los puntos de entrada bloqueados. */
export function DialogoBloqueo(props: Props) {
  return props.abierto ? <Abierto {...props} /> : null
}

function Abierto({ alCerrar, alCambiar, alCerrarReproductor }: Props) {
  const { fijarEditor } = useSalidaAudio()
  const [eleccion, setEleccion] = useState<{ valor: string; salida: SalidaEditor | null }>({
    valor: '',
    salida: null
  })
  const { salida } = eleccion
  return (
    <Dialogo
      abierto
      titulo={EDI_BLOQUEO.titulo}
      onCancelar={alCerrar}
      enfoqueInicial="[data-entendido]"
      ancho="36rem"
      acciones={
        <>
          <Boton variante="secundario" onClick={alCerrarReproductor}>
            {EDI_BLOQUEO.cerrar}
          </Boton>
          <Boton
            variante="secundario"
            disabled={!salida}
            onClick={() => {
              if (salida) void fijarEditor(salida).then((ok) => ok && alCambiar())
            }}
          >
            {EDI_BLOQUEO.editar}
          </Boton>
          <Boton variante="primario" data-entendido onClick={alCerrar}>
            {EDI_BLOQUEO.entendido}
          </Boton>
        </>
      }
    >
      <p>{EDI_BLOQUEO.cuerpo}</p>
      <ElegirOtraSalida
        vacio={EDI_BLOQUEO.elegir}
        valor={eleccion.valor}
        alElegir={(valor, nueva) => setEleccion({ valor, salida: nueva })}
      />
    </Dialogo>
  )
}

/** `edi.sonando` (spec 15): la canción que suena no se edita, aunque el editor tenga su salida. */
export function DialogoSonando({ abierto, alCerrar }: Pick<Props, 'abierto' | 'alCerrar'>) {
  return (
    <Dialogo
      abierto={abierto}
      titulo={EDI_SONANDO.titulo}
      onCancelar={alCerrar}
      enfoqueInicial="[data-entendido]"
      ancho="30rem"
      acciones={
        <Boton variante="primario" data-entendido onClick={alCerrar}>
          {EDI_BLOQUEO.entendido}
        </Boton>
      }
    >
      <p>{EDI_SONANDO.cuerpo}</p>
    </Dialogo>
  )
}
