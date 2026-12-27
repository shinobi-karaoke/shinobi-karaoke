import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { instanteDeFondo, type FondoMedio } from '@shared/estilo'
import estilos from './pantallaLetra.module.css'

/** Diferencia con la canción que se corrige buscando; por debajo, un salto se notaría más. */
const DERIVA_MAXIMA_S = 0.2

export const urlDeMedio = (m: Pick<FondoMedio, 'id' | 'tipo'>): string =>
  `shinobi-media://fondos/${m.id}.${m.tipo === 'video' ? 'webm' : 'jpg'}`

interface Props {
  medio: FondoMedio
  reproduciendo: boolean
  /** Reloj de la canción; sin él, el primer fotograma. */
  obtenerTiempoAudio?: () => number
  /** Exportación: el instante exacto. */
  tiempoFijoMs?: number
  /** Movimiento reducido o vista detenida: el primer fotograma. */
  estatico: boolean
}

/** Imagen o video detrás de la letra (ADR 0036). Si no carga, deja ver el color o degradado. */
export function CapaFondo(props: Props) {
  const { medio } = props
  const [fallido, setFallido] = useState<string | null>(null)
  if (fallido === medio.id) return null
  const encuadre: CSSProperties = {
    objectFit: medio.ajuste === 'llenar' ? 'cover' : 'contain',
    objectPosition: `${medio.x * 100}% ${medio.y * 100}%`,
    transformOrigin: `${medio.x * 100}% ${medio.y * 100}%`,
    transform: medio.zoom === 1 ? undefined : `scale(${medio.zoom})`,
    filter: medio.oscurecer ? `brightness(${1 - medio.oscurecer})` : undefined
  }
  const alFallar = (): void => setFallido(medio.id)
  return medio.tipo === 'imagen' ? (
    <img
      className={estilos.medio}
      data-fondo-medio=""
      src={urlDeMedio(medio)}
      alt=""
      style={encuadre}
      onError={alFallar}
    />
  ) : (
    <VideoFondo {...props} key={medio.id} encuadre={encuadre} alFallar={alFallar} />
  )
}

function VideoFondo({
  medio,
  reproduciendo,
  obtenerTiempoAudio,
  tiempoFijoMs,
  estatico,
  encuadre,
  alFallar
}: Props & { encuadre: CSSProperties; alFallar(): void }) {
  const video = useRef<HTMLVideoElement>(null)
  const { fps = 30, duracion_ms = 1 } = medio
  const [cargado, setCargado] = useState(false)

  // Exportación: la búsqueda empieza en el mismo paso síncrono; quien captura espera con `fondoAsentado`.
  useLayoutEffect(() => {
    if (tiempoFijoMs === undefined || !video.current) return
    const t = instanteDeFondo({ fps, duracion_ms }, tiempoFijoMs)
    if (Math.abs(video.current.currentTime - t) > 1e-4) video.current.currentTime = t
  }, [tiempoFijoMs, fps, duracion_ms])

  useEffect(() => {
    const v = video.current
    if (!v || !cargado || tiempoFijoMs !== undefined) return
    const sonando = reproduciendo && !estatico
    const seguir = (tolerancia: number): void => {
      const t = instanteDeFondo({ fps, duracion_ms }, estatico ? 0 : (obtenerTiempoAudio?.() ?? 0))
      const total = duracion_ms / 1000
      const d = Math.abs(v.currentTime - t)
      // Cerca de la vuelta, «casi al final» y «casi al principio» están juntos.
      if (!v.seeking && Math.min(d, Math.abs(total - d)) > tolerancia) v.currentTime = t
    }
    if (sonando) void v.play().catch(() => undefined)
    else v.pause()
    seguir(sonando ? DERIVA_MAXIMA_S : 0.5 / fps)
    let raf = requestAnimationFrame(function vigilar() {
      seguir(sonando ? DERIVA_MAXIMA_S : 0.5 / fps)
      raf = requestAnimationFrame(vigilar)
    })
    return () => cancelAnimationFrame(raf)
  }, [cargado, reproduciendo, estatico, obtenerTiempoAudio, tiempoFijoMs, fps, duracion_ms])

  return (
    <video
      ref={video}
      className={estilos.medio}
      data-fondo-medio=""
      src={urlDeMedio(medio)}
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      style={encuadre}
      onLoadedData={() => setCargado(true)}
      onError={alFallar}
    />
  )
}

/** Exportación: se cumple cuando el medio de fondo ya enseña el instante pedido (o no hay medio). */
export async function fondoAsentado(raiz: ParentNode = document): Promise<void> {
  const medio = raiz.querySelector<HTMLImageElement | HTMLVideoElement>('[data-fondo-medio]')
  if (!medio) return
  if (medio instanceof HTMLImageElement) {
    await medio.decode().catch(() => undefined)
    return
  }
  while (medio.isConnected && !medio.error && (medio.seeking || medio.readyState < 2)) {
    await new Promise<void>((listo) => {
      const fin = (): void => {
        clearTimeout(tope)
        for (const e of ['seeked', 'loadeddata', 'error']) medio.removeEventListener(e, fin)
        listo()
      }
      const tope = setTimeout(fin, 250)
      for (const e of ['seeked', 'loadeddata', 'error']) medio.addEventListener(e, fin)
    })
  }
}
