import { useId, useRef, useState } from 'react'
import { MAX_CANTA, type EntradaIpc } from '@shared/sesion'
import { Boton } from '../../../componentes/Boton'
import { Dialogo } from '../../../componentes/Dialogo'
import { useSala } from '../../../sala/useSala'
import { useSesion } from '../../../sesion/ProveedorSesion'
import { CANTA } from '../../../sesion/textos'
import estilos from './panelCola.module.css'

/** Nombres escritos en esta sesión de la app, del más reciente al más antiguo. */
let recientes: string[] = []
const MAX_SUGERENCIAS = 8

/** «¿Quién canta?» (docs/ux/12): el nombre sale en la otra pantalla, como en las canciones pedidas. */
export function DialogoCanta({ entrada, alCerrar }: { entrada: EntradaIpc; alCerrar(): void }) {
  const { estado, acciones } = useSesion()
  const sala = useSala()
  const id = useId()
  const formulario = useRef<HTMLFormElement>(null)
  const [nombre, setNombre] = useState(entrada.canta ?? '')
  const enCola = [estado?.activa, ...(estado?.pendientes ?? [])].flatMap((e) => e?.canta ?? [])
  const invitados = sala.estado?.invitados.map((i) => i.nombre) ?? []
  const sugerencias = [...new Set([...recientes, ...invitados, ...enCola])]
    .filter((n) => n !== entrada.canta)
    .slice(0, MAX_SUGERENCIAS)

  const guardar = (valor: string): void => {
    const canta = valor.trim()
    if (canta) recientes = [canta, ...recientes.filter((n) => n !== canta)].slice(0, 20)
    // El estado que llega por eventos es la fuente de verdad.
    void acciones.cola.canta(entrada.entradaId, canta).catch(() => undefined)
    alCerrar()
  }

  return (
    <Dialogo
      abierto
      titulo={CANTA.titulo(entrada.titulo)}
      onCancelar={alCerrar}
      enfoqueInicial="[data-canta]"
      acciones={
        <>
          {entrada.canta && <Boton onClick={() => guardar('')}>{CANTA.quitar}</Boton>}
          <Boton onClick={alCerrar}>{CANTA.cancelar}</Boton>
          <Boton variante="primario" onClick={() => formulario.current?.requestSubmit()}>
            {CANTA.guardar}
          </Boton>
        </>
      }
    >
      <form
        ref={formulario}
        className={estilos.canta}
        onSubmit={(e) => {
          e.preventDefault()
          guardar(nombre)
        }}
      >
        <label htmlFor={id}>{CANTA.nombre}</label>
        <input
          id={id}
          type="text"
          data-canta=""
          maxLength={MAX_CANTA}
          autoComplete="off"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
        <p className={estilos.nota}>{CANTA.ayuda}</p>
        {sugerencias.length > 0 && (
          <div className={estilos.acciones} role="group" aria-label={CANTA.sugerencias}>
            {sugerencias.map((n) => (
              <Boton key={n} onClick={() => guardar(n)}>
                {n}
              </Boton>
            ))}
          </div>
        )}
      </form>
    </Dialogo>
  )
}
