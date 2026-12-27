import type { EstadoSecundariaIpc } from '@shared/sesion'
import { SALA } from '../../../sala/textos'
import { TarjetaSala } from './TarjetaSala'
import estilos from './sesion.module.css'

/** Sobre la canción, por unos segundos: quién canta al empezar y, si se pide, el QR de la sala. */
export function SobreLaCancion({
  canta,
  entradaId,
  sala
}: {
  canta?: string
  entradaId: string
  sala?: NonNullable<EstadoSecundariaIpc['sala']>
}) {
  if (!canta && !sala) return null
  return (
    <div className={estilos.sobre}>
      {canta && (
        // La clave repite el rótulo al cambiar de canción o de nombre.
        <div key={`${entradaId}|${canta}`} className={estilos.rotulo} data-testid="rotulo-canta">
          {SALA.canta(canta)}
        </div>
      )}
      {sala && <TarjetaSala sala={sala} />}
    </div>
  )
}
