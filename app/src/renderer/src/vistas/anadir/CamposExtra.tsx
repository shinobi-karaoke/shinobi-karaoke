import { useId, useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import {
  anadirALista,
  artistaConInvitados,
  MAX_ETIQUETA,
  MAX_ETIQUETAS,
  MAX_GENERO,
  MAX_INVITADOS_CANCION,
  repartirInvitados,
  type DatosExtra
} from '@shared/datosExtra'
import type { ValoresDatosIpc } from '@shared/ipc'
import { Boton } from '../../componentes/Boton'
import { CampoTexto } from '../../componentes/Campos'
import { Icono } from '../../componentes/Icono'
import { CampoCombo, type OpcionCombo } from './CampoCombo'
import { TEXTO_EXTRA as T } from './textos'
import estilos from './anadir.module.css'

/** Varios valores en un campo: Intro o coma añade, ✕ quita y Retroceso con el campo vacío quita el último. */
function CampoLista({
  etiqueta,
  ayuda,
  valores,
  opciones,
  max,
  maxLength,
  alCambiar
}: {
  etiqueta: string
  ayuda: string
  valores: readonly string[]
  opciones: OpcionCombo[]
  max: number
  maxLength: number
  alCambiar(valores: string[]): void
}) {
  const id = useId()
  const [escrito, setEscrito] = useState('')
  const anadir = (texto: string): void => {
    const nuevos = anadirALista(valores, texto.split(','), max)
    if (nuevos.length > valores.length) alCambiar(nuevos)
    setEscrito('')
  }
  const alTeclear = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' && escrito.trim() !== '') {
      e.preventDefault()
      anadir(escrito)
    } else if (e.key === 'Backspace' && escrito === '' && valores.length > 0) {
      alCambiar(valores.slice(0, -1))
    }
  }
  return (
    <div className={estilos.campoLista}>
      <CampoCombo
        id={id}
        etiqueta={etiqueta}
        ayuda={valores.length >= max ? T.lleno(max) : ayuda}
        value={escrito}
        opciones={opciones.filter((o) => !valores.includes(o.valor))}
        maxLength={maxLength}
        onChange={(v) => (v.includes(',') ? anadir(v) : setEscrito(v))}
        // Lo escrito sin Intro no se pierde al salir.
        onBlur={() => anadir(escrito)}
        alResolver={(v) => {
          if (opciones.some((o) => o.valor === v)) anadir(v)
        }}
        onKeyDown={alTeclear}
      />
      {valores.length > 0 && (
        <ul className={estilos.fichas} aria-label={etiqueta}>
          {valores.map((v) => (
            <li key={v}>
              {v}
              <button
                type="button"
                aria-label={T.quitar(v)}
                onClick={() => {
                  alCambiar(valores.filter((x) => x !== v))
                  document.getElementById(id)?.focus()
                }}
              >
                <Icono icono={X} tamano={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Invitados, año, género y etiquetas (spec 03, ADR 0039). Todos opcionales. */
export function CamposExtra({
  artista,
  extra,
  biblioteca,
  alCambiar,
  alSalir
}: {
  artista: string
  extra: DatosExtra
  biblioteca: ValoresDatosIpc
  /** `artista` viene solo si se repartió «Nombre ft. Otro». */
  alCambiar(extra: DatosExtra, artista?: string): void
  alSalir?: () => void
}) {
  const invitados = extra.invitados ?? []
  const reparto = repartirInvitados(artista)
  const [anio, setAnio] = useState<string | null>(null)
  const anioVisible = anio ?? (extra.anio == null ? '' : String(extra.anio))
  return (
    <>
      {reparto && (
        <span role="status" className={estilos.unificar}>
          {T.reparto(reparto.artista, reparto.invitados)}
          <Boton
            tamano="normal"
            onClick={() =>
              alCambiar(
                {
                  ...extra,
                  invitados: anadirALista(invitados, reparto.invitados, MAX_INVITADOS_CANCION)
                },
                reparto.artista
              )
            }
          >
            {T.repartir}
          </Boton>
        </span>
      )}
      <CampoLista
        etiqueta={T.invitados}
        ayuda={
          invitados.length > 0
            ? T.seVera(artistaConInvitados(artista, invitados))
            : T.invitadosAyuda
        }
        valores={invitados}
        opciones={biblioteca.artistas}
        max={MAX_INVITADOS_CANCION}
        maxLength={200}
        alCambiar={(v) => alCambiar({ ...extra, invitados: v })}
      />
      <div className={estilos.dosCampos}>
        <CampoTexto
          type="text"
          inputMode="numeric"
          etiqueta={T.anio}
          value={anioVisible}
          maxLength={4}
          onChange={(e) => {
            const v = e.target.value.trim()
            setAnio(v)
            if (v === '') alCambiar({ ...extra, anio: null })
            else if (/^[12]\d{3}$/.test(v) && Number(v) <= 2100) {
              alCambiar({ ...extra, anio: Number(v) })
            }
          }}
          onBlur={() => {
            // Un año a medias vuelve al último válido.
            setAnio(null)
            alSalir?.()
          }}
        />
        <CampoCombo
          etiqueta={T.genero}
          value={extra.genero ?? ''}
          opciones={biblioteca.generos ?? []}
          maxLength={MAX_GENERO}
          onChange={(v) => alCambiar({ ...extra, genero: v === '' ? null : v })}
          onBlur={alSalir}
        />
      </div>
      <CampoLista
        etiqueta={T.etiquetas}
        ayuda={T.etiquetasAyuda}
        valores={extra.etiquetas ?? []}
        opciones={biblioteca.etiquetas ?? []}
        max={MAX_ETIQUETAS}
        maxLength={MAX_ETIQUETA}
        alCambiar={(v) => alCambiar({ ...extra, etiquetas: v })}
      />
    </>
  )
}
