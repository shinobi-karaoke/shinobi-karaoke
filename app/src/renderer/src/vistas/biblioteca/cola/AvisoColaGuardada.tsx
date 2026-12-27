import { useEffect, useState } from 'react'
import { AvisoEnLinea } from '../../../componentes/AvisoEnLinea'
import { Boton } from '../../../componentes/Boton'
import { mostrarToast } from '../../../componentes/gestorToasts'
import { useSesion } from '../../../sesion/ProveedorSesion'
import { COLA_GUARDADA } from '../../../sesion/textos'
import estilos from './panelCola.module.css'

/** «Tenías 8 canciones en la cola»: solo al abrir la app, hasta decidir o empezar otra (ADR 0046). */
export function AvisoColaGuardada() {
  const { estado, abrirPanel } = useSesion()
  const [n, setN] = useState(0)
  const [ocupado, setOcupado] = useState(false)
  const hayCola = (estado?.pendientes.length ?? 0) > 0 || Boolean(estado?.activa)
  useEffect(() => {
    // Las pruebas de otras vistas montan una API sin esto.
    const leer = window.shinobi.cola?.guardada as (() => Promise<number>) | undefined
    let vivo = true
    void leer?.().then(
      (c) => vivo && setN(c),
      () => undefined
    )
    return () => {
      vivo = false
    }
  }, [])
  if (n === 0 || (hayCola && !ocupado)) return null

  const recuperar = async (): Promise<void> => {
    setOcupado(true)
    const recuperadas = await window.shinobi.cola.recuperar().catch(() => 0)
    setN(0)
    setOcupado(false)
    if (recuperadas > 0) abrirPanel()
    if (recuperadas < n) {
      mostrarToast({ tipo: 'info', mensaje: COLA_GUARDADA.parcial(recuperadas, n) })
    }
  }
  return (
    <AvisoEnLinea
      tipo="info"
      accion={
        <span className={estilos.acciones}>
          <Boton cargando={ocupado} onClick={() => void recuperar()}>
            {COLA_GUARDADA.recuperar}
          </Boton>
          <Boton
            variante="fantasma"
            onClick={() => {
              setN(0)
              void window.shinobi.cola.descartar().catch(() => undefined)
            }}
          >
            {COLA_GUARDADA.descartar}
          </Boton>
        </span>
      }
    >
      {COLA_GUARDADA.texto(n)}
    </AvisoEnLinea>
  )
}
