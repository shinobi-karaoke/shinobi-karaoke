import { useId } from 'react'
import type { FuenteElegida, TipoAudioElegido } from './eleccion'
import { TRATO } from './textos'
import estilos from './anadir.module.css'

export interface EleccionVideo {
  /** Guardar también la imagen; si no, solo el audio. */
  guardar: boolean
  /** El video ya muestra la letra. */
  talCual: boolean
}

interface Props {
  tipo: TipoAudioElegido | null
  fuente: FuenteElegida
  valor: EleccionVideo
  alCambiar(valor: EleccionVideo): void
}

/** «¿Qué hacemos con el video?» (docs/ux/03, ADR 0037): solo si la fuente tiene imagen. */
export function TratoVideo({ tipo, fuente, valor, alCambiar }: Props) {
  const id = useId()
  const t = fuente.deYoutube ? TRATO.youtube : TRATO.local
  const opciones = [
    { guardar: false, etiqueta: t.audio, ayuda: TRATO.audioAyuda },
    { guardar: true, etiqueta: t.video, ayuda: TRATO.videoAyuda }
  ]
  return (
    <fieldset className={estilos.tipoAudio} data-trato-video>
      <legend className="t-subtitulo">{TRATO.titulo}</legend>
      <div className={estilos.tarjetasTipo}>
        {opciones.map((o) => (
          <label key={o.etiqueta} className={estilos.tarjetaTipo}>
            <input
              type="radio"
              name={`${id}-trato`}
              checked={valor.guardar === o.guardar}
              aria-label={o.etiqueta}
              aria-describedby={`${id}-${o.guardar}`}
              onChange={() => alCambiar({ ...valor, guardar: o.guardar })}
            />
            <span>
              <strong>{o.etiqueta}</strong>
              <span id={`${id}-${o.guardar}`} className={estilos.ayuda}>
                {o.ayuda}
              </span>
            </span>
          </label>
        ))}
      </div>
      {valor.guardar && tipo === 'instrumental' && (
        <label className={estilos.casillaTrato}>
          <input
            type="checkbox"
            checked={valor.talCual}
            onChange={(e) => alCambiar({ ...valor, talCual: e.target.checked })}
          />
          <span>
            {TRATO.talCual}
            <span className={estilos.ayuda}>
              {valor.talCual ? TRATO.talCualSi : TRATO.talCualNo}
            </span>
          </span>
        </label>
      )}
    </fieldset>
  )
}
