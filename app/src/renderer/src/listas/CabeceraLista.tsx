import { ListPlus } from 'lucide-react'
import type { ResumenCancionIpc } from '@shared/ipc'
import { ID_FAVORITOS, type Lista } from '@shared/listas'
import { Boton } from '../componentes/Boton'
import { Icono } from '../componentes/Icono'
import { MenuContextual } from '../componentes/MenuContextual'
import { LIS } from './textos'
import estilos from './listas.module.css'

interface Props {
  lista: Pick<Lista, 'id' | 'nombre'>
  /** Las canciones de la lista que hay en la biblioteca, en su orden. */
  canciones: readonly ResumenCancionIpc[]
  alEncolar(ids: string[]): void
  alRenombrar(): void
  alEliminar(): void
  alSalir(): void
  /** Solo en «Cantadas hace poco». */
  alBorrarHistorial?(): void
}

/** Nombre de la lista abierta y lo que se hace con ella entera (docs/ux/02, «Mis listas»). */
export function CabeceraLista(p: Props) {
  const { lista, canciones } = p
  const cantables = canciones.filter((c) => !c.danada && c.estado === 'lista').map((c) => c.id)
  return (
    <div className={estilos.cabecera}>
      <h2 className="t-subtitulo">{lista.nombre}</h2>
      <p>{LIS.recuento(canciones.length)}</p>
      <Boton
        variante="primario"
        noDisponible={cantables.length === 0 ? LIS.sinListas : undefined}
        onClick={() => p.alEncolar(cantables)}
      >
        <Icono icono={ListPlus} tamano={16} />
        {LIS.aLaCola}
      </Boton>
      <Boton variante="fantasma" onClick={p.alSalir}>
        {LIS.salir}
      </Boton>
      {p.alBorrarHistorial && canciones.length > 0 && (
        <Boton variante="fantasma" onClick={p.alBorrarHistorial}>
          {LIS.borrarHistorial}
        </Boton>
      )}
      {lista.id !== ID_FAVORITOS && !p.alBorrarHistorial && (
        <MenuContextual
          etiqueta={LIS.mas(lista.nombre)}
          items={[
            { id: 'renombrar', etiqueta: LIS.renombrar, alSeleccionar: p.alRenombrar },
            {
              id: 'eliminar',
              etiqueta: LIS.eliminar,
              destructivo: true,
              alSeleccionar: p.alEliminar
            }
          ]}
        />
      )}
    </div>
  )
}
