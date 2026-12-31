import { useEffect, useRef, useState } from 'react'
import type { EstadoSecundariaIpc } from '@shared/sesion'

const FUNDIDO_MS = 900
const PASO_MS = 50

/** Orden al azar que no cambia mientras las canciones sean las mismas. */
export function barajar(ids: readonly string[], azar: () => number = Math.random): string[] {
  const r = [...ids]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[r[i], r[j]] = [r[j]!, r[i]!]
  }
  return r
}

/**
 * Música entre canciones (ADR 0045): suena mientras no se canta y sigue por donde iba en la pausa
 * siguiente. Está siempre montada para conservar la pista y su posición; `musica` ausente la calla.
 */
export function MusicaEntre({
  musica,
  volumen,
  salida = ''
}: {
  musica: EstadoSecundariaIpc['musica']
  /** Volumen general, 0 si está silenciado. */
  volumen: number
  /** Salida de audio del karaoke; vacía, la predeterminada (ADR 0048). */
  salida?: string
}) {
  const audio = useRef<HTMLAudioElement>(null)
  const [orden, setOrden] = useState<string[]>([])
  const [indice, setIndice] = useState(0)
  /** Pistas seguidas que no se pudieron abrir: con todas rotas, se calla. */
  const fallos = useRef(0)

  // La lista solo llega mientras suena: al cantar se conserva la última.
  const clave = musica?.canciones.join('|') ?? null
  const [claveVista, setClaveVista] = useState<string | null>(null)
  if (clave !== null && clave !== claveVista) {
    setClaveVista(clave)
    const actual = orden[indice]
    const nuevas = clave.split('|')
    // La que sonaba sigue la primera si continúa en la lista.
    setOrden(
      actual && nuevas.includes(actual)
        ? [actual, ...barajar(nuevas.filter((c) => c !== actual))]
        : barajar(nuevas)
    )
    setIndice(0)
  }
  const pista = orden[indice]
  const activa = musica !== undefined && pista !== undefined
  const nivel = Math.min(1, Math.max(0, (musica?.volumen ?? 0) * volumen))

  // Antes que el efecto que la hace sonar: empieza ya por su salida.
  const montada = pista !== undefined
  useEffect(() => {
    const a = audio.current
    if (!a || (a.sinkId ?? '') === salida) return
    void a.setSinkId(salida).catch(() => a.setSinkId('').catch(() => undefined))
  }, [salida, montada])

  useEffect(() => {
    const a = audio.current
    if (!a) return
    if (activa) {
      if (a.paused) a.volume = 0
      void a.play().catch(() => undefined)
    }
    const destino = activa ? nivel : 0
    const salto = PASO_MS / FUNDIDO_MS
    const t = setInterval(() => {
      const falta = destino - a.volume
      if (Math.abs(falta) <= salto) {
        a.volume = destino
        if (!activa) a.pause()
        clearInterval(t)
      } else a.volume += Math.sign(falta) * salto
    }, PASO_MS)
    return () => clearInterval(t)
  }, [activa, nivel, pista])

  const siguiente = (): void => {
    if (orden.length > 1) setIndice((i) => (i + 1) % orden.length)
    else if (audio.current) {
      audio.current.currentTime = 0
      void audio.current.play().catch(() => undefined)
    }
  }

  if (pista === undefined) return null
  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption -- música de fondo, sin controles
    <audio
      ref={audio}
      src={`shinobi-media://${pista}/fuente/mezcla.flac`}
      data-testid="musica-entre"
      onPlaying={() => {
        fallos.current = 0
      }}
      onEnded={siguiente}
      onError={() => {
        if (++fallos.current < orden.length) siguiente()
      }}
    />
  )
}
