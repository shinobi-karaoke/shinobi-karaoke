import type { LucideIcon } from 'lucide-react'
import { SHURIKEN } from './trazosLogo'

interface Props {
  size?: number | string
  className?: string
}

/** El shuriken del logo, con la forma de un icono de Lucide: sirve de rueda de carga y de motivo. */
function Trazo({ size = 24, className }: Props) {
  return (
    <svg
      viewBox="64 64 384 384"
      width={size}
      height={size}
      className={className}
      data-shuriken=""
      aria-hidden="true"
    >
      <path fill="currentColor" fillRule="evenodd" d={SHURIKEN} />
    </svg>
  )
}

export const Shuriken = Trazo as unknown as LucideIcon
