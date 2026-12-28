import { LETRAS, SHURIKEN } from './trazosLogo'
import estilos from './logo.module.css'

function Aro({ transform }: { transform?: string }) {
  return (
    <g transform={transform}>
      <circle cx="256" cy="256" r="214" fill="none" stroke="currentColor" strokeWidth="84" />
      <g transform="translate(256 256) scale(0.82) translate(-256 -256)">
        <path className={estilos.shuriken} fillRule="evenodd" d={SHURIKEN} />
      </g>
    </g>
  )
}

/**
 * Logo completo: el nombre con las dos «O» en forma de aro y un shuriken rojo dentro. Las letras
 * toman el color del texto y el alto, el de la clase. Con `decorativo` no lo anuncia el lector.
 */
export function Logo({
  className = '',
  decorativo = false,
  entrada = false
}: {
  className?: string
  decorativo?: boolean
  /** Al arrancar: las letras se barren como la letra de una canción y los shurikens llegan girando. */
  entrada?: boolean
}) {
  return (
    <svg
      viewBox="-30 -754 10351 809"
      className={`${estilos.logo} ${entrada ? estilos.entrada : ''} ${className}`}
      {...(decorativo ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'Shinobi Karaoke' })}
    >
      <path className={estilos.letras} fill="currentColor" d={LETRAS} />
      <Aro transform="translate(2692 -724.5) scale(1.4629)" />
      <Aro transform="translate(8041 -724.5) scale(1.4629)" />
    </svg>
  )
}

/** Versión mínima, en un solo color: el aro con el shuriken. */
export function LogoMinimo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <circle cx="256" cy="256" r="222" fill="none" stroke="currentColor" strokeWidth="52" />
      <path
        transform="translate(256 256) scale(0.96) translate(-256 -256)"
        fill="currentColor"
        fillRule="evenodd"
        d={SHURIKEN}
      />
    </svg>
  )
}
