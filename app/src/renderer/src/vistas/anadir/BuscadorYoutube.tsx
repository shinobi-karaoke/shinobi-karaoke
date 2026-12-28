import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MAX_BUSQUEDA_YOUTUBE, type ResultadoBusquedaIpc } from '@shared/ipc'
import { Boton } from '../../componentes/Boton'
import { CampoTexto } from '../../componentes/Campos'
import { formatearDuracion } from '../biblioteca/tarjeta'
import { Miniatura } from './Miniatura'
import { BUSCAR } from './textos'
import estilos from './anadir.module.css'

export interface Busqueda {
  texto: string
  karaoke: boolean
  /** `null`: aún no se ha buscado. */
  resultados: ResultadoBusquedaIpc[] | null
}

/** Lo que se envía a YouTube: con la casilla, se añade «karaoke» si no estaba ya. */
export const textoDeBusqueda = ({ texto, karaoke }: Busqueda): string =>
  karaoke && !/\bkaraoke\b/i.test(texto) ? `${texto.trim()} karaoke` : texto.trim()

interface Props {
  valor: Busqueda
  buscando: boolean
  alCambiar(valor: Busqueda): void
  alBuscar(texto: string): void
  alCancelar(): void
  alElegir(resultado: ResultadoBusquedaIpc): void
}

/** «Buscar en YouTube» (docs/ux/03, propuesta 050). Solo consulta al pulsar «Buscar». */
export function BuscadorYoutube({
  valor,
  buscando,
  alCambiar,
  alBuscar,
  alCancelar,
  alElegir
}: Props) {
  const campo = useRef<HTMLInputElement>(null)
  const [vacio, setVacio] = useState(false)
  useEffect(() => campo.current?.focus(), [])
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (buscando) return
    if (!valor.texto.trim()) {
      setVacio(true)
      campo.current?.focus()
      return
    }
    alBuscar(textoDeBusqueda(valor))
  }
  return (
    <>
      <form className={estilos.formulario} noValidate role="search" onSubmit={enviar}>
        <div className={estilos.campoEnlace}>
          <CampoTexto
            ref={campo}
            etiqueta={BUSCAR.etiqueta}
            value={valor.texto}
            // Deja sitio para « karaoke».
            maxLength={MAX_BUSQUEDA_YOUTUBE - 8}
            readOnly={buscando}
            error={vacio ? BUSCAR.vacio : undefined}
            onChange={(e) => {
              setVacio(false)
              alCambiar({ ...valor, texto: e.target.value })
            }}
          />
          {buscando ? (
            <Boton onClick={alCancelar}>{BUSCAR.cancelar}</Boton>
          ) : (
            <Boton variante="primario" type="submit">
              {BUSCAR.buscar}
            </Boton>
          )}
        </div>
        <label className={estilos.casillaTrato}>
          <input
            type="checkbox"
            checked={valor.karaoke}
            onChange={(e) => alCambiar({ ...valor, karaoke: e.target.checked })}
          />
          <span>{BUSCAR.karaoke}</span>
        </label>
      </form>
      <p role="status" className={estilos.ayuda}>
        {buscando
          ? BUSCAR.buscando
          : valor.resultados === null
            ? BUSCAR.ayuda
            : valor.resultados.length === 0
              ? BUSCAR.nada
              : BUSCAR.n(valor.resultados.length)}
      </p>
      {!!valor.resultados?.length && (
        <ul className={estilos.resultados} aria-label={BUSCAR.resultados}>
          {valor.resultados.map((r) => (
            <li key={r.id}>
              <button type="button" disabled={buscando} onClick={() => alElegir(r)}>
                <Miniatura url={r.miniaturaDataUrl} />
                <span className={estilos.datosResumen}>
                  <span className={estilos.nombre}>{r.titulo}</span>
                  <span>
                    {r.canal} · {formatearDuracion(Math.round(r.duracionS * 1000))}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
