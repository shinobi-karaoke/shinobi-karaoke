import { useRef, useState } from 'react'
import { Heart, ListMusic } from 'lucide-react'
import { ID_FAVORITOS, MAX_NOMBRE_LISTA, nombreDeListaRepetido, type Lista } from '@shared/listas'
import { Boton } from '../componentes/Boton'
import { CampoTexto } from '../componentes/Campos'
import { Dialogo } from '../componentes/Dialogo'
import { Icono } from '../componentes/Icono'
import { mostrarToast } from '../componentes/gestorToasts'
import { LIS } from './textos'
import type { useListas } from './useListas'
import estilos from './listas.module.css'

export type PedidoLista =
  /** Elegir una lista o crear otra con estas canciones. */
  | { tipo: 'anadir'; canciones: string[]; titulo?: string }
  /** Crear con estas canciones (la cola, o ninguna). */
  | { tipo: 'crear'; canciones: string[] }
  | { tipo: 'renombrar'; lista: Lista }

interface Props {
  pedido: PedidoLista
  datos: ReturnType<typeof useListas>
  alCerrar(): void
  /** Lista recién creada. */
  alCrear?(id: string): void
}

/** Añadir a una lista, crearla o renombrarla (docs/ux/02, «Mis listas»). */
export function DialogoLista({ pedido, datos, alCerrar, alCrear }: Props) {
  const { listas, cambiar } = datos
  const formulario = useRef<HTMLFormElement>(null)
  const [nombre, setNombre] = useState(pedido.tipo === 'renombrar' ? pedido.lista.nombre : '')
  const [intentado, setIntentado] = useState(false)
  const excepto = pedido.tipo === 'renombrar' ? pedido.lista.id : undefined
  const error =
    nombre.trim() === ''
      ? LIS.errorVacio
      : nombreDeListaRepetido(nombre, listas, excepto)
        ? LIS.errorRepetido
        : null

  const enviar = async (): Promise<void> => {
    setIntentado(true)
    if (error) {
      formulario.current?.querySelector('input')?.focus()
      return
    }
    if (pedido.tipo === 'renombrar') {
      if (await cambiar({ tipo: 'renombrar', id: pedido.lista.id, nombre })) alCerrar()
      return
    }
    const antes = new Set(listas.map((l) => l.id))
    const nuevas = await cambiar({ tipo: 'crear', nombre, canciones: pedido.canciones })
    if (!nuevas) return
    mostrarToast({ tipo: 'exito', mensaje: LIS.creada(nombre.trim()) })
    alCerrar()
    const creada = nuevas.find((l) => !antes.has(l.id))
    if (creada) alCrear?.(creada.id)
  }

  const anadirA = async (l: Lista): Promise<void> => {
    if (pedido.tipo !== 'anadir') return
    const faltan = pedido.canciones.filter((c) => !l.canciones.includes(c)).length
    if (!(await cambiar({ tipo: 'agregar', id: l.id, canciones: pedido.canciones }))) return
    mostrarToast({ tipo: 'exito', mensaje: LIS.anadidas(faltan, l.nombre) })
    alCerrar()
  }

  return (
    <Dialogo
      abierto
      titulo={
        pedido.tipo === 'renombrar'
          ? LIS.tituloRenombrar
          : pedido.tipo === 'anadir'
            ? LIS.tituloAnadir(pedido.canciones.length, pedido.titulo)
            : pedido.canciones.length > 0
              ? LIS.tituloCola(pedido.canciones.length)
              : LIS.tituloNueva
      }
      onCancelar={alCerrar}
      enfoqueInicial={pedido.tipo === 'anadir' ? '[data-lista]' : '[data-nombre-lista]'}
      acciones={
        <>
          <Boton onClick={alCerrar}>{LIS.cancelar}</Boton>
          <Boton variante="primario" onClick={() => formulario.current?.requestSubmit()}>
            {pedido.tipo === 'renombrar' ? LIS.guardar : LIS.crear}
          </Boton>
        </>
      }
    >
      <div className={estilos.dialogo}>
        {pedido.tipo === 'anadir' && (
          <div className={estilos.existentes} role="group" aria-label={LIS.existentes}>
            {listas.map((l) => (
              <Boton key={l.id} data-lista="" onClick={() => void anadirA(l)}>
                <Icono icono={l.id === ID_FAVORITOS ? Heart : ListMusic} tamano={16} />
                {l.nombre}
              </Boton>
            ))}
          </div>
        )}
        <form
          ref={formulario}
          onSubmit={(e) => {
            e.preventDefault()
            void enviar()
          }}
        >
          <CampoTexto
            etiqueta={pedido.tipo === 'renombrar' ? LIS.nombreRenombrar : LIS.nombre}
            data-nombre-lista=""
            maxLength={MAX_NOMBRE_LISTA}
            autoComplete="off"
            value={nombre}
            error={intentado && error ? error : undefined}
            onChange={(e) => setNombre(e.target.value)}
          />
        </form>
      </div>
    </Dialogo>
  )
}
