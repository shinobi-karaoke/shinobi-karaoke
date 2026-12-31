import { useEffect, useRef, useState } from 'react'
import type { ProgresoVozIpc } from '@shared/ipc'
import type { ResultadoTranscribir } from '@shared/sincronia'
import { AvisoEnLinea } from '../../componentes/AvisoEnLinea'
import { BarraProgreso } from '../../componentes/BarraProgreso'
import { Boton } from '../../componentes/Boton'
import { PedirFuncion } from '../funciones/PedirFuncion'
import { useFunciones } from '../funciones/useFunciones'
import estilos from './letra.module.css'

/** Textos de docs/ux/05 · Funciones opcionales. */
const EV = {
  pide: '¿La letra no está en internet? La app puede escribir un borrador desde la voz.',
  ayuda: 'La app escucha la voz y escribe un borrador. Lo corriges antes de usarlo.',
  boton: 'Escribirla desde la voz',
  espera: 'Esperando a que termine otra canción…',
  escribiendo: 'Escribiendo la letra desde la voz…',
  cancelar: 'Cancelar',
  nada: 'No se entendió ninguna frase en la voz.',
  error: 'No se pudo escribir la letra desde la voz.'
} as const

const dos = (n: number): string => String(n).padStart(2, '0')
/** Con los tiempos aproximados delante, la vista de pegar los conserva. */
export const comoLrc = (r: Pick<ResultadoTranscribir, 'lineas'>): string =>
  r.lineas
    .map((l) => {
      const cs = Math.round(l.inicio_ms / 10)
      return `[${dos(Math.floor(cs / 6000))}:${dos(Math.floor(cs / 100) % 60)}.${dos(cs % 100)}]${l.texto}`
    })
    .join('\n')

/** Borrador de la letra desde la voz: el texto se entrega a la vista de pegar para corregirlo. */
export function EscribirDesdeVoz({
  cancionId,
  alEscribir
}: {
  cancionId: string
  alEscribir(texto: string): void
}) {
  const { estado } = useFunciones()
  const [progreso, setProgreso] = useState<Pick<ProgresoVozIpc, 'fase' | 'valor'> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ocupado = useRef(false)
  useEffect(
    () =>
      window.shinobi.voz?.alProgreso((p) => {
        if (ocupado.current && p.cancionId === cancionId && p.fase !== 'fin')
          setProgreso({ fase: p.fase, valor: p.valor })
      }),
    [cancionId]
  )
  useEffect(
    () => () => {
      if (ocupado.current) void window.shinobi.voz.cancelar(cancionId).catch(() => undefined)
    },
    [cancionId]
  )
  if (!estado) return null
  if (!estado.instaladas.includes('transcribir'))
    return (
      <PedirFuncion id="transcribir" estado={estado}>
        {EV.pide}
      </PedirFuncion>
    )
  const escribir = async () => {
    if (ocupado.current) return
    ocupado.current = true
    setError(null)
    setProgreso({ fase: 'preparando', valor: null })
    try {
      const r = await window.shinobi.voz.transcribir(cancionId)
      ocupado.current = false
      if (r.lineas.length === 0) setError(EV.nada)
      else alEscribir(comoLrc(r))
    } catch (e) {
      const codigo = (e as { codigo?: string } | null)?.codigo
      if (codigo !== 'CANCELADO') setError(codigo === 'LETRA_NO_ENCONTRADA' ? EV.nada : EV.error)
    } finally {
      ocupado.current = false
      setProgreso(null)
    }
  }
  const valor = progreso?.fase === 'escuchando' ? progreso.valor : null
  return (
    <div className={estilos.desdeVoz}>
      {progreso ? (
        <>
          <p role="status">{progreso.fase === 'en_espera' ? EV.espera : EV.escribiendo}</p>
          <BarraProgreso
            etiqueta={EV.escribiendo}
            valor={valor === null ? 0 : Math.floor(valor * 100)}
            indeterminada={valor === null}
          />
          <div>
            <Boton
              onClick={() => void window.shinobi.voz.cancelar(cancionId).catch(() => undefined)}
            >
              {EV.cancelar}
            </Boton>
          </div>
        </>
      ) : (
        <>
          <p>{EV.ayuda}</p>
          <div>
            <Boton onClick={() => void escribir()}>{EV.boton}</Boton>
          </div>
        </>
      )}
      {error && <AvisoEnLinea tipo="error">{error}</AvisoEnLinea>}
    </div>
  )
}
