import { useCallback, useEffect, useRef, useState, type ActionDispatch } from 'react'
import type { ProgresoVozIpc } from '@shared/ipc'
import type { Letra } from '@shared/letra'
import { OFFSET_MAXIMO_MS } from '@shared/letrasBusqueda'
import { aplicarSincronia, lineasParaSincronizar } from '@shared/sincronia'
import { mostrarToast } from '../../../componentes/gestorToasts'
import type { AccionEditor } from '../estado'
import { VZ } from './textos'

interface Opciones {
  cancionId: string
  letra: Letra
  duracionMs: number
  /** `version` del historial del editor. */
  version: number
  despachar: ActionDispatch<[AccionEditor]>
  anunciar(texto: string): void
}

export const mensajeError = (codigo: string | undefined, otro: string = VZ.error): string =>
  codigo === 'IDIOMA_NO_ADMITIDO'
    ? VZ.idioma
    : codigo === 'MEMORIA_INSUFICIENTE'
      ? VZ.memoria
      : otro

/**
 * «Sincronizar con la voz» (ADR 0047): main escucha y el editor aplica sobre la letra que tenga al terminar,
 * en un solo paso de «Deshacer».
 */
export function useSincronizarVoz(opciones: Opciones) {
  const ultimo = useRef(opciones)
  useEffect(() => {
    ultimo.current = opciones
  })
  const [progreso, setProgreso] = useState<Pick<ProgresoVozIpc, 'fase' | 'valor'> | null>(null)
  const ocupado = useRef(false)
  const { cancionId } = opciones
  useEffect(
    () =>
      window.shinobi.voz?.alProgreso((p) => {
        if (ocupado.current && p.cancionId === ultimo.current.cancionId && p.fase !== 'fin')
          setProgreso({ fase: p.fase, valor: p.valor })
      }),
    []
  )
  // Salir del editor deja de escuchar: el resultado ya no tendría dónde aplicarse.
  useEffect(
    () => () => {
      if (ocupado.current) void window.shinobi.voz.cancelar(cancionId).catch(() => undefined)
    },
    [cancionId]
  )

  const pedir = useCallback(async () => {
    if (ocupado.current) return
    ocupado.current = true
    setProgreso({ fase: 'preparando', valor: null })
    const { cancionId: id, letra } = ultimo.current
    try {
      const { lineas: alineadas, sin_letra } = await window.shinobi.voz.sincronizar({
        cancionId: id,
        lineas: lineasParaSincronizar(letra)
      })
      const o = ultimo.current
      const pedidos = new Map(letra.lineas.map((l) => [l.id, l.texto]))
      // Una línea cuyo texto cambió mientras se escuchaba no recibe tiempos de otro texto.
      const vigentes = alineadas.filter(
        (a) => o.letra.lineas.find((l) => l.id === a.id)?.texto === pedidos.get(a.id)
      )
      const r = aplicarSincronia(o.letra, vigentes, {
        duracionMs: o.duracionMs,
        sinLetra: sin_letra
      })
      const huecosNuevos =
        JSON.stringify(r.letra.voz_sin_letra) !== JSON.stringify(o.letra.voz_sin_letra)
      if (r.cambiadas.length === 0 && !huecosNuevos) {
        mostrarToast({ tipo: 'info', mensaje: VZ.nada })
        o.anunciar(VZ.nada)
        return
      }
      o.despachar({
        tipo: 'ajustar_silencios',
        propuesta: {
          letra: r.letra,
          cambios: [],
          lineasCambiadas: Math.max(1, r.cambiadas.length),
          finesFijadosCambiados: 0,
          huecosLargos: 0,
          sinVoz: [],
          espera: null
        },
        versionCalculo: o.version,
        ahora: performance.now()
      })
      const mensaje = VZ.hecho(r.cambiadas.length, r.dudosas.length)
      mostrarToast({
        tipo: 'exito',
        mensaje,
        accion: { etiqueta: VZ.deshacer, alAccionar: () => o.despachar({ tipo: 'deshacer' }) }
      })
      o.anunciar(mensaje)
    } catch (e) {
      const codigo = (e as { codigo?: string } | null)?.codigo
      if (codigo !== 'CANCELADO') mostrarToast({ tipo: 'error', mensaje: mensajeError(codigo) })
    } finally {
      ocupado.current = false
      setProgreso(null)
    }
  }, [])

  const cancelar = useCallback(
    () => void window.shinobi.voz.cancelar(ultimo.current.cancionId).catch(() => undefined),
    []
  )
  return { progreso, pedir, cancelar }
}

/**
 * «Marcar el inicio»: mueve la letra entera para que la primera línea empiece en `ahoraMs`. Si la letra no
 * tiene tiempos, pone el de la primera línea.
 */
export function marcarInicio(
  letra: Letra,
  ahoraMs: number,
  despachar: ActionDispatch<[AccionEditor]>
): void {
  const deshacer = {
    etiqueta: VZ.deshacer,
    alAccionar: () => despachar({ tipo: 'deshacer' })
  }
  const primera = letra.lineas.find((l) => l.tipo === 'linea' && l.inicio_ms !== null)
  if (!primera || primera.inicio_ms === null) {
    const linea = letra.lineas.find((l) => l.tipo === 'linea')
    if (!linea) {
      mostrarToast({ tipo: 'aviso', mensaje: VZ.inicioSinLetra })
      return
    }
    const ms = Math.max(0, Math.round((ahoraMs - letra.offset_ms) / 10) * 10)
    despachar({ tipo: 'seleccionar', id: linea.id })
    despachar({ tipo: 'fijar_inicio', ms, ahora: performance.now() })
    mostrarToast({ tipo: 'exito', mensaje: VZ.inicioPrimera, accion: deshacer })
    return
  }
  const offsetMs = Math.round((ahoraMs - primera.inicio_ms) / 10) * 10
  if (Math.abs(offsetMs) > OFFSET_MAXIMO_MS) {
    mostrarToast({ tipo: 'aviso', mensaje: VZ.inicioLejos })
    return
  }
  despachar({
    tipo: 'cambiar_desfase',
    offsetMs,
    desfaseCorregidoMs: null,
    ahora: performance.now()
  })
  mostrarToast({
    tipo: 'exito',
    mensaje: VZ.inicioHecho,
    accion: deshacer
  })
}
