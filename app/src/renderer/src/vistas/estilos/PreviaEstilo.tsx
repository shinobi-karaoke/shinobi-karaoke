import { useCallback, useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import type { Estilo } from '@shared/estilo'
import type { Letra } from '@shared/letra'
import { BotonIcono } from '../../componentes/BotonIcono'
import { ControlSegmentado } from '../../componentes/ControlSegmentado'
import { PantallaLetra } from '../../karaoke/PantallaLetra'
import { useMovimientoReducido } from '../../karaoke/useMovimientoReducido'
import type { useEjemploEspera } from '../editor/estilo/useEspera'
import { DURACION_LETRA_EJEMPLO_MS, type VocesEjemplo } from './letraEjemplo'
import { EST } from './textos'
import estilos from './estilos.module.css'

interface Props {
  estilo: Estilo
  letra: Letra
  voces: VocesEjemplo
  alCambiarVoces(v: VocesEjemplo): void
  /** «Ver un ejemplo» del panel: sustituye a la letra mientras dura. */
  ejemplo: ReturnType<typeof useEjemploEspera>
}

/** Letra de ejemplo en bucle con un reloj propio: no suena nada. */
export function PreviaEstilo({ estilo, letra, voces, alCambiarVoces, ejemplo }: Props) {
  const reducido = useMovimientoReducido()
  const [sonando, setSonando] = useState(!reducido)
  // `desde`: instante del reloj en que la posición era `posicion`.
  const reloj = useRef({ desde: 0, posicion: 2500 })

  useEffect(() => {
    if (!sonando) return
    const r = reloj.current
    r.desde = performance.now()
    return () => {
      r.posicion = (r.posicion + performance.now() - r.desde) % DURACION_LETRA_EJEMPLO_MS
    }
  }, [sonando])

  const tiempo = useCallback(() => {
    const { desde, posicion } = reloj.current
    if (desde === 0) return posicion
    return (posicion + performance.now() - desde) % DURACION_LETRA_EJEMPLO_MS
  }, [])

  const activo = ejemplo.ejemplo
  return (
    <section className={estilos.previa} aria-label={EST.previa}>
      <div className={estilos.hueco}>
        <div className={estilos.lienzo}>
          <PantallaLetra
            key={activo ? 'ejemplo' : 'letra'}
            letra={activo?.letra ?? letra}
            estilo={activo ? { ...estilo, espera: activo.espera } : estilo}
            vistaPrevia
            duracionMs={activo?.duracionMs ?? DURACION_LETRA_EJEMPLO_MS}
            titulo={EST.previaEtiqueta}
            artista=""
            idEstatico={letra.lineas[0]?.id}
            reproduciendo={activo !== null || sonando}
            obtenerTiempoAudio={activo ? ejemplo.obtenerTiempo : tiempo}
            etiqueta={activo ? ejemplo.etiqueta : EST.previaEtiqueta}
            fondoEstatico={!sonando && !activo}
          />
        </div>
      </div>
      <div className={estilos.controles}>
        <BotonIcono
          icono={sonando ? Pause : Play}
          etiqueta={sonando ? EST.pausar : EST.reproducir}
          onClick={() => setSonando((s) => !s)}
        />
        <ControlSegmentado
          etiqueta={EST.voces}
          valor={voces}
          opciones={[
            { valor: 'uno', etiqueta: EST.uno },
            { valor: 'duo', etiqueta: EST.duo }
          ]}
          onCambio={alCambiarVoces}
        />
      </div>
    </section>
  )
}
