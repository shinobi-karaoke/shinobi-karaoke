import { AudioLines, Flag } from 'lucide-react'
import type { ProgresoVozIpc } from '@shared/ipc'
import { BarraProgreso } from '../../../componentes/BarraProgreso'
import { Boton } from '../../../componentes/Boton'
import { Icono } from '../../../componentes/Icono'
import { PedirFuncion } from '../../funciones/PedirFuncion'
import { useFunciones } from '../../funciones/useFunciones'
import { VZ } from './textos'

export interface PropsSincronizarVoz {
  /** Por qué no se puede ahora; `null` si se puede. */
  motivo: string | null
  progreso: Pick<ProgresoVozIpc, 'fase' | 'valor'> | null
  pedir(): void
  cancelar(): void
}

/** Contenido de «Sincronizar con la voz» en la pestaña Funciones. */
export function SincronizarVoz({ motivo, progreso, pedir, cancelar }: PropsSincronizarVoz) {
  const { estado } = useFunciones()
  if (estado && !estado.instaladas.includes('sincronizar'))
    return (
      <PedirFuncion id="sincronizar" estado={estado}>
        {VZ.pide}
      </PedirFuncion>
    )
  if (progreso) {
    const pct = progreso.valor === null ? null : Math.floor(progreso.valor * 100)
    const texto =
      progreso.fase === 'en_espera'
        ? VZ.espera
        : progreso.fase === 'escuchando' && pct !== null
          ? VZ.escuchando(pct)
          : VZ.preparando
    return (
      <>
        <p>{texto}</p>
        <BarraProgreso etiqueta={VZ.titulo} valor={pct ?? 0} indeterminada={pct === null} />
        <div>
          <Boton onClick={cancelar}>{VZ.cancelar}</Boton>
        </div>
      </>
    )
  }
  return (
    <>
      <p>{VZ.ayuda}</p>
      <div>
        <Boton data-funcion="sincronizar-voz" noDisponible={motivo ?? undefined} onClick={pedir}>
          <Icono icono={AudioLines} />
          {VZ.boton}
        </Boton>
      </div>
      {motivo && <p>{motivo}</p>}
    </>
  )
}

/** En una canción sin voz, lo único que hace falta: dónde empieza la primera línea. */
export function MarcarInicio({ marcar }: { marcar(): void }) {
  return (
    <>
      <p>{VZ.inicioAyuda}</p>
      <div>
        <Boton data-funcion="marcar-inicio" onClick={marcar}>
          <Icono icono={Flag} />
          {VZ.inicioBoton}
        </Boton>
      </div>
    </>
  )
}
