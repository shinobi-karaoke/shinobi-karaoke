import { useState } from 'react'
import { Pencil, Play } from 'lucide-react'
import type { HuecoVoz, PropuestaVoz } from '@shared/letra'
import { MAX_CARACTERES_LINEA } from '@shared/letrasBusqueda'
import { BarraProgreso } from '../../../componentes/BarraProgreso'
import { Boton } from '../../../componentes/Boton'
import { Icono } from '../../../componentes/Icono'
import { PedirFuncion } from '../../funciones/PedirFuncion'
import { useFunciones } from '../../funciones/useFunciones'
import { FALTA, minuto } from '../textosLetraCompleta'
import { porcentaje, type ProgresoEscucha } from './useEscuchaVoz'
import estilos from './letraCompleta.module.css'

export interface PropsCompletarLetra {
  huecos: readonly HuecoVoz[]
  progreso: ProgresoEscucha | null
  /** Por qué no se puede ahora; `null` si se puede. */
  motivo: string | null
  /** Sin él (sesión en otra pantalla) no se cambia nada. */
  editable: boolean
  escribir(): void
  cancelar(): void
  escuchar(desdeMs: number, hastaMs: number): void
  aceptar(desdeMs: number, indice: number, texto: string, coro: boolean): void
  descartar(desdeMs: number, indice?: number): void
}

function Propuesta({
  propuesta,
  editable,
  aceptar,
  descartar
}: {
  propuesta: PropuestaVoz
  editable: boolean
  aceptar(texto: string, coro: boolean): void
  descartar(): void
}) {
  const [texto, setTexto] = useState(propuesta.texto)
  const vacia = texto.trim() === ''
  const inactivo = !editable || vacia || undefined
  return (
    <div className={estilos.propuesta} data-propuesta="">
      <input
        type="text"
        value={texto}
        maxLength={MAX_CARACTERES_LINEA}
        readOnly={!editable}
        aria-label={FALTA.campo(minuto(propuesta.inicio_ms))}
        onChange={(e) => setTexto(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || inactivo) return
          e.preventDefault()
          aceptar(texto, false)
        }}
      />
      <div className={estilos.fila}>
        <Boton aria-disabled={inactivo} onClick={() => !inactivo && aceptar(texto, false)}>
          {FALTA.anadir}
        </Boton>
        <Boton
          variante="fantasma"
          aria-disabled={inactivo}
          onClick={() => !inactivo && aceptar(texto, true)}
        >
          {FALTA.coro}
        </Boton>
        <Boton
          variante="fantasma"
          aria-disabled={!editable || undefined}
          onClick={() => editable && descartar()}
        >
          {FALTA.descartar}
        </Boton>
      </div>
    </div>
  )
}

/** Funciones › «Voz sin letra» (docs/ux/06). */
export function CompletarLetra({
  huecos,
  progreso,
  motivo,
  editable,
  escribir,
  cancelar,
  escuchar,
  aceptar,
  descartar
}: PropsCompletarLetra) {
  const { estado } = useFunciones()
  const sinFuncion = estado !== null && !estado.instaladas.includes('transcribir')
  const porEscribir = huecos.some((h) => h.propuestas === undefined)
  return (
    <>
      <p>{FALTA.resumen(huecos.length)}</p>
      {progreso ? (
        <>
          <p>{FALTA.trabajando(porcentaje(progreso))}</p>
          <BarraProgreso
            etiqueta={FALTA.titulo}
            valor={porcentaje(progreso) ?? 0}
            indeterminada={porcentaje(progreso) === null}
          />
          <div>
            <Boton onClick={cancelar}>{FALTA.cancelar}</Boton>
          </div>
        </>
      ) : sinFuncion ? (
        <PedirFuncion id="transcribir" estado={estado}>
          {FALTA.pide}
        </PedirFuncion>
      ) : (
        porEscribir && (
          <div>
            <Boton
              data-funcion="escribir-lo-que-falta"
              noDisponible={motivo ?? undefined}
              onClick={escribir}
            >
              <Icono icono={Pencil} />
              {FALTA.escribir}
            </Boton>
          </div>
        )
      )}
      <ul className={estilos.lista}>
        {huecos.map((h) => {
          const a = minuto(h.desde_ms)
          const b = minuto(h.hasta_ms)
          return (
            <li key={h.desde_ms} data-hueco={h.desde_ms}>
              <div className={estilos.fila}>
                <span className="t-tiempo">
                  {a} – {b}
                </span>
                <Boton
                  variante="fantasma"
                  aria-label={FALTA.escuchar(a, b)}
                  onClick={() => escuchar(h.desde_ms, h.hasta_ms)}
                >
                  <Icono icono={Play} tamano={16} />
                </Boton>
                {!h.propuestas?.length && (
                  <Boton
                    variante="fantasma"
                    aria-label={FALTA.descartarTramo(a, b)}
                    aria-disabled={!editable || undefined}
                    onClick={() => editable && descartar(h.desde_ms)}
                  >
                    {FALTA.descartar}
                  </Boton>
                )}
              </div>
              {h.propuestas?.length === 0 && <p>{FALTA.nada}</p>}
              {h.propuestas?.map((p, i) => (
                <Propuesta
                  key={`${p.inicio_ms}:${p.texto}`}
                  propuesta={p}
                  editable={editable}
                  aceptar={(texto, coro) => aceptar(h.desde_ms, i, texto, coro)}
                  descartar={() => descartar(h.desde_ms, i)}
                />
              ))}
            </li>
          )
        })}
      </ul>
    </>
  )
}
