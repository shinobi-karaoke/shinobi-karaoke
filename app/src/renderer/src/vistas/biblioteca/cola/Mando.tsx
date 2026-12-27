import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react'
import type { Config } from '@shared/config'
import { BotonIcono } from '../../../componentes/BotonIcono'
import { Deslizador } from '../../../componentes/Deslizador'
import { MANDO } from '../../../sesion/textos'
import estilos from './panelCola.module.css'
import { textoTiempoLargo } from './tiempo'

/** Progreso de la canción de la otra pantalla: se mueve al soltar, para no buscar en cada píxel. */
export function BarraPosicion({
  titulo,
  posicionMs,
  duracionMs,
  inactivo,
  alBuscar
}: {
  titulo: string
  posicionMs: number
  duracionMs: number
  inactivo: boolean
  alBuscar(ms: number): void
}) {
  const [elegida, setElegida] = useState<number | null>(null)
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pulsado = useRef(false)
  useEffect(() => () => clearTimeout(espera.current), [])
  const soltar = (ms: number): void => {
    clearTimeout(espera.current)
    alBuscar(ms)
    // La posición nueva tarda un poco en volver de la otra pantalla.
    espera.current = setTimeout(() => setElegida(null), 1200)
  }
  const valor = Math.min(duracionMs, elegida ?? posicionMs)
  return (
    <Deslizador
      className={estilos.posicion}
      etiqueta={MANDO.posicion(titulo)}
      valor={valor}
      max={Math.max(1, duracionMs)}
      textoValor={`${textoTiempoLargo(valor)} de ${textoTiempoLargo(duracionMs)}`}
      disabled={inactivo}
      onPointerDown={() => {
        pulsado.current = true
      }}
      onPointerUp={(e) => {
        pulsado.current = false
        if (elegida !== null) soltar(e.currentTarget.valueAsNumber)
      }}
      onPointerCancel={() => {
        pulsado.current = false
        setElegida(null)
      }}
      alCambiar={(ms) => {
        setElegida(ms)
        clearTimeout(espera.current)
        if (!pulsado.current) espera.current = setTimeout(() => soltar(ms), 250)
      }}
    />
  )
}

type Sonido = Pick<
  Config['reproductor'],
  'volumen' | 'silenciado' | 'voz_guia' | 'voz_guia_silenciada'
>

/** Volumen y voz guía de la otra pantalla: comparte los ajustes del reproductor. */
export function MandoSonido({ sinVoz }: { sinVoz: boolean }) {
  const [sonido, setSonido] = useState<Sonido | null>(null)
  const pendiente = useRef<Partial<Sonido>>({})
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    let vivo = true
    const leer = (c: Config): void => {
      if (vivo && Object.keys(pendiente.current).length === 0) setSonido(c.reproductor)
    }
    const baja = window.shinobi.alCambiarConfig(leer)
    void window.shinobi.config.obtener().then(leer, () => undefined)
    return () => {
      vivo = false
      baja()
    }
  }, [])

  const enviar = (): void => {
    clearTimeout(espera.current)
    espera.current = undefined
    const reproductor = pendiente.current
    pendiente.current = {}
    if (Object.keys(reproductor).length === 0) return
    void window.shinobi.config.actualizar({ reproductor }).catch(() => undefined)
  }
  useEffect(() => enviar, [])

  if (!sonido) return null
  const cambiar = (cambio: Partial<Sonido>): void => {
    pendiente.current = { ...pendiente.current, ...cambio }
    setSonido({ ...sonido, ...cambio })
    espera.current ??= setTimeout(enviar, 120)
  }
  const fila = (
    nombre: string,
    nivel: 'volumen' | 'voz_guia',
    mudo: 'silenciado' | 'voz_guia_silenciada',
    iconos: [typeof Mic, typeof Mic]
  ) => (
    <div className={estilos.sonido}>
      <BotonIcono
        icono={iconos[sonido[mudo] ? 1 : 0]}
        etiqueta={sonido[mudo] ? MANDO.activar(nombre) : MANDO.silenciar(nombre)}
        onClick={() => cambiar({ [mudo]: !sonido[mudo] })}
      />
      <span className="t-pequeno">{nombre}</span>
      <Deslizador
        etiqueta={nombre}
        valor={sonido[mudo] ? 0 : sonido[nivel]}
        textoValor={`${Math.round((sonido[mudo] ? 0 : sonido[nivel]) * 100)} %`}
        alCambiar={(v) => cambiar({ [nivel]: v, [mudo]: v === 0 })}
      />
    </div>
  )
  return (
    <div className={estilos.sonidos} data-mando-sonido="">
      {fila(MANDO.volumen, 'volumen', 'silenciado', [Volume2, VolumeX])}
      {!sinVoz && fila(MANDO.voz, 'voz_guia', 'voz_guia_silenciada', [Mic, MicOff])}
    </div>
  )
}
