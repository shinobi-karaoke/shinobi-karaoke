import { useCallback, useEffect, useMemo, useRef, useState, type ActionDispatch } from 'react'
import { calidadVigente, type Calidad } from '@shared/calidad'
import type { Letra, PropuestaVoz } from '@shared/letra'
import { aceptarPropuesta, huecosVigentes } from '@shared/letras/completar'
import { mostrarToast } from '../../../componentes/gestorToasts'
import type { AccionEditor } from '../estado'
import { FALTA, NOTA } from '../textosLetraCompleta'
import { mensajeError } from './useSincronizarVoz'
import { codigoDe, useEscuchaVoz } from './useEscuchaVoz'

interface Opciones {
  cancionId: string
  letra: Letra
  duracionMs: number
  calidadInicial: Calidad | null
  despachar: ActionDispatch<[AccionEditor]>
  anunciar(texto: string): void
  /** Guarda lo pendiente; `false` si no se pudo. */
  vaciar(): Promise<boolean>
}

/** «Voz sin letra» y «Nota de calidad» (docs/ux/06; ADR 0049). */
export function useLetraCompleta(opciones: Opciones) {
  const ultimo = useRef(opciones)
  useEffect(() => {
    ultimo.current = opciones
  })
  const { cancionId, letra, duracionMs, calidadInicial, despachar } = opciones
  const huecos = useMemo(() => huecosVigentes(letra, duracionMs), [letra, duracionMs])
  const [calidad, setCalidad] = useState(calidadInicial)
  const nota = useMemo(() => calidadVigente(calidad, letra), [calidad, letra])
  const completar = useEscuchaVoz(cancionId)
  const valorar = useEscuchaVoz(cancionId)

  const deshacer = useMemo(
    () => ({ etiqueta: 'Deshacer', alAccionar: () => despachar({ tipo: 'deshacer' }) }),
    [despachar]
  )
  const avisar = useCallback((tipo: 'exito' | 'info' | 'aviso' | 'error', mensaje: string) => {
    mostrarToast({ tipo, mensaje })
    ultimo.current.anunciar(mensaje)
  }, [])

  const escribir = useCallback(async () => {
    const pendientes = huecosVigentes(ultimo.current.letra, ultimo.current.duracionMs).filter(
      (h) => h.propuestas === undefined
    )
    if (pendientes.length === 0) return
    await completar.correr(async () => {
      try {
        const oidas = await window.shinobi.voz.completar({
          cancionId,
          tramos: pendientes.map(({ desde_ms, hasta_ms }) => ({ desde_ms, hasta_ms }))
        })
        const porTramo = new Map<number, PropuestaVoz[]>(
          pendientes.map((h, i) => [h.desde_ms, oidas[i] ?? []])
        )
        despachar({ tipo: 'propuestas_voz', porTramo, ahora: performance.now() })
        avisar('exito', FALTA.hecho(oidas.reduce((n, p) => n + p.length, 0)))
      } catch (e) {
        const codigo = codigoDe(e)
        if (codigo !== 'CANCELADO') avisar('error', mensajeError(codigo, FALTA.error))
      }
    })
    // `completar.correr` es estable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cancionId, despachar, avisar])

  const aceptar = (desdeMs: number, indice: number, texto: string, coro: boolean): void => {
    const accion = { desdeMs, indice, texto, coro, idNuevo: crypto.randomUUID(), duracionMs }
    if (aceptarPropuesta(letra, accion).letra === null) {
      avisar('aviso', FALTA.noCabe)
      return
    }
    despachar({ tipo: 'aceptar_propuesta', ...accion, ahora: performance.now() })
    const mensaje = coro ? FALTA.anadidaCoro : FALTA.anadida
    mostrarToast({ tipo: 'exito', mensaje, accion: deshacer })
    opciones.anunciar(mensaje)
  }
  const descartar = (desdeMs: number, indice?: number): void => {
    despachar({
      tipo: 'descartar_voz',
      desdeMs,
      ...(indice === undefined ? {} : { indice }),
      ahora: performance.now()
    })
    mostrarToast({ tipo: 'info', mensaje: FALTA.descartada, accion: deshacer })
    opciones.anunciar(FALTA.descartada)
  }

  const calcular = useCallback(async () => {
    await valorar.correr(async () => {
      try {
        if (!(await ultimo.current.vaciar())) return
        const nueva = await window.shinobi.voz.valorar(cancionId)
        if (nueva) setCalidad(nueva)
        else avisar('info', NOTA.nada)
      } catch (e) {
        const codigo = codigoDe(e)
        if (codigo !== 'CANCELADO') avisar('error', mensajeError(codigo, NOTA.error))
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cancionId, avisar])

  return {
    huecos,
    completar: { progreso: completar.progreso, cancelar: completar.cancelar, escribir },
    aceptar,
    descartar,
    nota: {
      vigente: nota,
      caducada: calidad !== null && nota === null,
      tramos: nota && calidad ? calidad.tramos : [],
      palabras: (nota && calidad?.palabras) || [],
      progreso: valorar.progreso,
      cancelar: valorar.cancelar,
      calcular
    },
    ocupado: completar.progreso !== null || valorar.progreso !== null
  }
}
