import type { FuncionId } from '@shared/funciones'
import type { EstadoFuncionesIpc } from '@shared/ipc'
import { AvisoEnLinea } from '../../componentes/AvisoEnLinea'
import { Boton } from '../../componentes/Boton'
import { pesoDe, tamano } from './modelo'
import { Aptitud, AvanceFunciones, ErrorFunciones } from './Piezas'
import { FN, FUNCION } from './textos'

/** Ofrece descargar una función en el sitio donde hace falta, con su tamaño y su avance. */
export function PedirFuncion({
  id,
  estado,
  children
}: {
  id: FuncionId
  estado: EstadoFuncionesIpc
  children: string
}) {
  const f = estado.catalogo.find((c) => c.id === id)
  if (!f?.disponible || estado.instaladas.includes(id)) return null
  const pendiente = estado.pendientes.includes(id)
  return (
    <AvisoEnLinea
      tipo="info"
      accion={
        pendiente ? undefined : (
          <Boton
            onClick={() => void window.shinobi.funciones.instalar([id]).catch(() => undefined)}
          >
            {FN.descargar(tamano(pesoDe(estado, [id]).total))}
          </Boton>
        )
      }
    >
      <p>{pendiente ? FN.descargando(FUNCION[id].nombre) : children}</p>
      {pendiente ? (
        <AvanceFunciones estado={estado} />
      ) : (
        <Aptitud valor={f.aptitud} estado={estado} />
      )}
      {estado.error?.pieza === id && <ErrorFunciones estado={estado} />}
    </AvisoEnLinea>
  )
}
