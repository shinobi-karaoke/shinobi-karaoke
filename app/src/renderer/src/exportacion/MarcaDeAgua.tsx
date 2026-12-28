import { LogoMinimo } from '../componentes/Logo'
import estilos from './exportacion.module.css'

/** Atribución del programa en todos los fotogramas (spec 10): el logo mínimo, fijo y en un color. */
export function MarcaDeAgua() {
  return (
    <div className={estilos.marca} data-marca-agua="">
      <LogoMinimo />
    </div>
  )
}
