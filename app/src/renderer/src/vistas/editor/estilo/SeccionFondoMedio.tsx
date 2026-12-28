import { useEffect, useRef, useState } from 'react'
import { OSCURECER_MAX, OSCURECER_PREDETERMINADO, ZOOM_FONDO_MAX } from '@shared/estilo'
import type { FondoMedio } from '@shared/estilo'
import { Boton } from '../../../componentes/Boton'
import { ControlSegmentado } from '../../../componentes/ControlSegmentado'
import { Deslizador } from '../../../componentes/Deslizador'
import estilos from '../panelEstilo.module.css'
import { T_MEDIO } from './textosMedio'

function textoDeError(e: unknown): string {
  const codigo = (e as { codigo?: string } | null)?.codigo
  if (codigo === 'FORMATO_NO_SOPORTADO') return T_MEDIO.error.formato
  if (codigo === 'SIN_ESPACIO') return T_MEDIO.error.espacio
  return T_MEDIO.error.otro
}

const porciento = (v: number): string => `${Math.round(v * 100)} %`

interface Props {
  medio: FondoMedio | undefined
  claveNueva(campo: string): string
  alCambiar(medio: FondoMedio | undefined, clave: string, agruparGesto?: boolean): void
}

/** «Imagen o video» de la sección Fondo (spec 06, propuesta 048). */
export function SeccionFondoMedio({ medio, claveNueva, alCambiar }: Props) {
  const [preparando, setPreparando] = useState(false)
  const [progreso, setProgreso] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Al terminar manda lo último que recibió el panel, no lo que había al abrir el diálogo.
  const vigente = useRef({ medio, alCambiar, montado: true })
  useEffect(() => {
    vigente.current = { medio, alCambiar, montado: true }
  })
  useEffect(
    () => () => {
      vigente.current.montado = false
      void window.shinobi?.fondos?.cancelar().catch(() => undefined)
    },
    []
  )

  async function elegir(): Promise<void> {
    setError(null)
    setPreparando(true)
    setProgreso(null)
    const baja = window.shinobi.fondos.alProgreso(setProgreso)
    try {
      const nuevo = await window.shinobi.fondos.elegir()
      if (!nuevo || !vigente.current.montado) return
      const previo = vigente.current.medio
      vigente.current.alCambiar(
        {
          ajuste: previo?.ajuste ?? 'llenar',
          x: 0.5,
          y: 0.5,
          zoom: 1,
          oscurecer: previo?.oscurecer ?? OSCURECER_PREDETERMINADO,
          ...nuevo
        },
        claveNueva('fondo_medio.elegir')
      )
    } catch (e) {
      setError(textoDeError(e))
    } finally {
      baja()
      setPreparando(false)
    }
  }

  const ajustar = (cambio: Partial<FondoMedio>, campo: string): void => {
    if (medio) alCambiar({ ...medio, ...cambio }, `fondo_medio.${campo}`)
  }
  const fila = (campo: 'x' | 'y' | 'zoom' | 'oscurecer', min: number, max: number) => {
    if (!medio) return null
    const texto = campo === 'zoom' ? `${medio.zoom.toFixed(1)}×` : porciento(medio[campo])
    return (
      <div className={estilos.filaMedio}>
        <span aria-hidden="true">{T_MEDIO[campo]}</span>
        <Deslizador
          etiqueta={T_MEDIO[campo]}
          valor={medio[campo]}
          min={min}
          max={max}
          textoValor={texto}
          alCambiar={(v) => ajustar({ [campo]: Math.round(v * 100) / 100 }, campo)}
        />
        <span aria-hidden="true">{texto}</span>
      </div>
    )
  }

  return (
    <div className={estilos.panel}>
      <h4>{T_MEDIO.titulo}</h4>
      {preparando ? (
        <div className={estilos.acciones}>
          <span role="status">
            {T_MEDIO.preparando}
            {progreso !== null && ` ${porciento(progreso)}`}
          </span>
          <Boton onClick={() => void window.shinobi.fondos.cancelar()}>{T_MEDIO.cancelar}</Boton>
        </div>
      ) : medio ? (
        <>
          <ControlSegmentado
            etiqueta={T_MEDIO.ajuste}
            valor={medio.ajuste}
            opciones={[
              { valor: 'llenar', etiqueta: T_MEDIO.llenar },
              { valor: 'ajustar', etiqueta: T_MEDIO.ajustar }
            ]}
            onCambio={(ajuste) => ajustar({ ajuste }, 'ajuste')}
          />
          {fila('x', 0, 1)}
          {fila('y', 0, 1)}
          {fila('zoom', 1, ZOOM_FONDO_MAX)}
          {fila('oscurecer', 0, OSCURECER_MAX)}
          <div className={estilos.acciones}>
            <Boton onClick={() => void elegir()}>{T_MEDIO.cambiar}</Boton>
            <Boton onClick={() => alCambiar(undefined, claveNueva('fondo_medio.quitar'))}>
              {T_MEDIO.quitar}
            </Boton>
          </div>
        </>
      ) : (
        <>
          <Boton onClick={() => void elegir()}>{T_MEDIO.anadir}</Boton>
          <p>{T_MEDIO.ayuda}</p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
