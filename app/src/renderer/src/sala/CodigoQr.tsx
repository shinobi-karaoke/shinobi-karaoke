import { useMemo } from 'react'
import { encode } from 'uqr'

/** QR en negro sobre blanco, con su margen: así lo leen todas las cámaras. */
export function CodigoQr({ texto, className }: { texto: string; className?: string }) {
  const { lado, trazo } = useMemo(() => {
    const { data, size } = encode(texto, { ecc: 'M', border: 3 })
    const trazo = data
      .flatMap((fila, y) => fila.map((negro, x) => (negro ? `M${x} ${y}h1v1h-1z` : '')))
      .join('')
    return { lado: size, trazo }
  }, [texto])
  return (
    <svg
      className={className}
      viewBox={`0 0 ${lado} ${lado}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      data-qr={texto}
    >
      <path fill="#fff" d={`M0 0h${lado}v${lado}H0z`} />
      <path fill="#000" d={trazo} />
    </svg>
  )
}
