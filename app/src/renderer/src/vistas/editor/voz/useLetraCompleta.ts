import { useCallback, useEffect, useMemo, useRef, useState, type ActionDispatch } from 'react'
import { calidadVigente, huellaCalidad, type Calidad } from '@shared/calidad'
import type { Letra, PropuestaVoz } from '@shared/letra'
import { aceptarPropuesta, huecosVigentes } from '@shared/letras/completar'
import { comoEstabaEscrita, usarPalabraOida, type PalabraDudosa } from '@shared/letras/palabraOida'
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
  // Por huella de la letra: cambiar una palabra por la oída no hace caducar la nota, y deshacerlo recupera la suya.
  const [notas, setNotas] = useState<ReadonlyMap<string, Calidad>>(
    () => new Map(calidadInicial ? [[calidadInicial.huella, calidadInicial]] : [])
  )
  const calidad = useMemo(() => notas.get(huellaCalidad(letra)) ?? null, [notas, letra])
  const nota = useMemo(() => calidadVigente(calidad, letra), [calidad, letra])
  const guardada = useRef(calidadInicial)
  useEffect(() => {
    if (!calidad || calidad === guardada.current) return
    guardada.current = calidad
    void (async () => {
      // El guardado del editor recibe la letra nueva en este mismo paso.
      await Promise.resolve()
      if (!(await ultimo.current.vaciar())) return
      const { huella, palabras = [] } = calidad
      await window.shinobi.voz.comprobadas({ cancionId, huella, palabras })
    })().catch(() => undefined)
  }, [calidad, cancionId])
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

  const comprobar = (palabra: PalabraDudosa, usar: boolean): void => {
    if (!calidad) return
    const es = (p: PalabraDudosa): boolean => p.ms === palabra.ms && p.escrita === palabra.escrita
    const sin = (c: Calidad): Calidad => ({ ...c, palabras: c.palabras?.filter((p) => !es(p)) })
    const { escrita } = palabra
    if (!usar) {
      setNotas(new Map([...notas].map(([h, c]) => [h, sin(c)])))
      avisar('info', NOTA.conservada(escrita))
      return
    }
    const nueva = usarPalabraOida(letra, palabra, duracionMs)
    if (!nueva) {
      avisar('aviso', NOTA.yaNoEsta)
      return
    }
    const huella = huellaCalidad(nueva)
    setNotas(new Map([...notas, [huella, { ...sin(calidad), huella }]]))
    despachar({ tipo: 'usar_oida', palabra, duracionMs, ahora: performance.now() })
    const mensaje = NOTA.usada(escrita, comoEstabaEscrita(escrita, palabra.oida))
    mostrarToast({ tipo: 'exito', mensaje, accion: deshacer })
    opciones.anunciar(mensaje)
  }

  const calcular = useCallback(async () => {
    await valorar.correr(async () => {
      try {
        if (!(await ultimo.current.vaciar())) return
        const nueva = await window.shinobi.voz.valorar(cancionId)
        if (nueva) {
          guardada.current = nueva
          setNotas(new Map([[nueva.huella, nueva]]))
        } else avisar('info', NOTA.nada)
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
      caducada: notas.size > 0 && nota === null,
      tramos: nota && calidad ? calidad.tramos : [],
      palabras: (nota && calidad?.palabras) || [],
      progreso: valorar.progreso,
      cancelar: valorar.cancelar,
      calcular,
      comprobar
    },
    ocupado: completar.progreso !== null || valorar.progreso !== null
  }
}
