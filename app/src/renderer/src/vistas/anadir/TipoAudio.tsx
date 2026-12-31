import { useId } from 'react'
import { AvisoEnLinea } from '../../componentes/AvisoEnLinea'
import { Boton } from '../../componentes/Boton'
import { pareceInstrumental, type FuenteElegida, type TipoAudioElegido } from './eleccion'
import type { EstadoFuncionesIpc } from '@shared/ipc'
import { PedirFuncion } from '../funciones/PedirFuncion'
import { PREPARA, TIPO } from './textos'
import estilos from './anadir.module.css'

const OPCIONES: { valor: TipoAudioElegido; etiqueta: string; ayuda: string }[] = [
  { valor: 'voz', etiqueta: TIPO.voz, ayuda: TIPO.vozAyuda },
  { valor: 'instrumental', etiqueta: TIPO.musica, ayuda: TIPO.musicaAyuda }
]

interface Props {
  valor: TipoAudioElegido | null
  /** Fuente ya elegida: su nombre puede sugerir que no tiene voz. */
  fuente: FuenteElegida | null
  alCambiar(valor: TipoAudioElegido): void
  /** Funciones opcionales; sin leer todavía, como siempre. */
  funciones?: EstadoFuncionesIpc | null
}

/** «¿Qué tipo de audio es?» (docs/ux/03 · «Ya es instrumental»): dos tarjetas excluyentes, ninguna por defecto. */
export function TipoAudio({ valor, fuente, alCambiar, funciones }: Props) {
  const id = useId()
  const sinSeparar = funciones != null && !funciones.instaladas.includes('separar')
  return (
    <fieldset className={estilos.tipoAudio} data-tipo-audio>
      <legend className="t-subtitulo">{TIPO.titulo}</legend>
      <div className={estilos.tarjetasTipo}>
        {OPCIONES.map((o) => (
          <label key={o.valor} className={estilos.tarjetaTipo}>
            <input
              type="radio"
              name={`${id}-tipo`}
              value={o.valor}
              checked={valor === o.valor}
              aria-label={o.etiqueta}
              aria-describedby={`${id}-${o.valor}`}
              onChange={() => alCambiar(o.valor)}
            />
            <span>
              <strong>{o.etiqueta}</strong>
              <span id={`${id}-${o.valor}`} className={estilos.ayuda}>
                {o.valor === 'voz' && sinSeparar ? PREPARA.necesitaSeparar : o.ayuda}
              </span>
            </span>
          </label>
        ))}
      </div>
      {valor === 'voz' && funciones && sinSeparar && (
        <PedirFuncion id="separar" estado={funciones}>
          {PREPARA.pideSeparar}
        </PedirFuncion>
      )}
      {valor === 'voz' && fuente && pareceInstrumental(fuente.nombre) && (
        <AvisoEnLinea
          tipo="info"
          accion={<Boton onClick={() => alCambiar('instrumental')}>{TIPO.sugerenciaUsar}</Boton>}
        >
          {TIPO.sugerencia}
        </AvisoEnLinea>
      )}
    </fieldset>
  )
}
