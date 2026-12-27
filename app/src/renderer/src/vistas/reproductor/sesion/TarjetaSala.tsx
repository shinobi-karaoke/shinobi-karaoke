import type { EstadoSecundariaIpc } from '@shared/sesion'
import { CodigoQr } from '../../../sala/CodigoQr'
import { ORG } from '../../../sala/textos'
import estilos from './sesion.module.css'

/** El QR de la sala, entre canciones y nunca sobre la letra (docs/ux/12, ADR 0038). */
export function TarjetaSala({ sala }: { sala: NonNullable<EstadoSecundariaIpc['sala']> }) {
  return (
    <div className={estilos.sala} data-testid="tarjeta-sala">
      <CodigoQr texto={sala.enlace} className={estilos.salaQr} />
      <div>
        <div className={estilos.tarjetaEtiqueta}>{ORG.escanea}</div>
        <div className={estilos.salaCodigo}>{sala.codigo}</div>
        <div>{new URL(sala.enlace).host}</div>
      </div>
    </div>
  )
}
