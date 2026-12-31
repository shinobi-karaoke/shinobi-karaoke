import { useCallback, type ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { Icono } from '../componentes/Icono'
import { useSesion } from './ProveedorSesion'
import estilos from './sesion.module.css'
import { EDI_BLOQUEO, EDI_SONANDO } from './textos'

/** Icono `lock` de 14 px junto al texto de un elemento bloqueado (sistema visual, fase 4). */
export function Candado(): ReactNode {
  return <Icono icono={Lock} tamano={14} className={estilos.candado} />
}

export interface AccionBloqueable {
  bloqueada: boolean
  /** `<Candado />` si la acción está bloqueada; `null` si no. */
  candado: ReactNode
  /** Lo que se añade al nombre accesible; vacío sin bloqueo. */
  aria: string
  /**
   * Atributos del elemento: con bloqueo, `aria-disabled` y el nombre accesible con
   * `edi.bloqueo.aria` añadido. Sin bloqueo no añade nada (`nombre` no se toca).
   */
  atributos(nombre: string): { 'aria-disabled'?: true; 'aria-label'?: string }
  /**
   * Ejecuta `accion`, o abre el diálogo `edi.bloqueo` si hay sesión. El elemento sigue
   * enfocable y el foco vuelve a él al cerrar el diálogo.
   */
  intentar(accion: () => void): void
}

/**
 * Acciones que abren Letra o Editor (spec 06, «Puntos de entrada bloqueados»). El elemento queda
 * `aria-disabled` con candado pero sigue enfocable: al pulsarlo se explica por qué.
 */
export function useAccionBloqueable(cancionId: string): AccionBloqueable {
  const { bloqueoDe, abrirBloqueo } = useSesion()
  const motivo = bloqueoDe(cancionId)
  const aria = motivo === null ? '' : motivo === 'cancion' ? EDI_SONANDO.aria : EDI_BLOQUEO.aria
  const intentar = useCallback(
    (accion: () => void) => {
      if (motivo) abrirBloqueo(motivo, accion)
      else accion()
    },
    [motivo, abrirBloqueo]
  )
  return {
    bloqueada: motivo !== null,
    candado: motivo ? <Candado /> : null,
    aria,
    atributos: (nombre) =>
      motivo ? { 'aria-disabled': true, 'aria-label': `${nombre}${aria}` } : {},
    intentar
  }
}
