import type { ResumenCancionIpc } from '@shared/ipc'
import { Boton } from '../../componentes/Boton'
import { Dialogo } from '../../componentes/Dialogo'
import { urlDePortada } from './imagen'
import { SelectorPortada } from './SelectorPortada'
import { POR } from './textos'

/** «Cambiar la portada…» de una canción que ya está en la biblioteca: cada cambio se guarda al momento. */
export function DialogoPortada({
  resumen,
  alCerrar
}: {
  resumen: ResumenCancionIpc
  alCerrar(): void
}) {
  const p = resumen.portada
  return (
    <Dialogo
      abierto
      titulo={`${POR.titulo} · ${resumen.titulo}`}
      ancho="36rem"
      onCancelar={alCerrar}
      acciones={
        <Boton variante="primario" onClick={alCerrar}>
          Listo
        </Boton>
      }
    >
      <SelectorPortada
        url={p ? urlDePortada(p.imagen) : null}
        original={p ? { url: urlDePortada(p.original), ajuste: p } : null}
        miniatura={resumen.miniatura}
        alCambiar={async (nueva) => {
          await window.shinobi.biblioteca.guardarPortada(resumen.id, nueva)
        }}
      />
    </Dialogo>
  )
}
