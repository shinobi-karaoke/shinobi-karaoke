import { WandSparkles } from 'lucide-react'
import type { ParteCancion } from '@shared/partesCancion'
import { Boton } from '../../componentes/Boton'
import { Icono } from '../../componentes/Icono'
import { minuto, SECCION } from './textosLetraCompleta'
import estilos from './voz/letraCompleta.module.css'

export interface PropsPartesCancion {
  partes: readonly ParteCancion[]
  offsetMs: number
  editable: boolean
  sugerir(): void
  ir(id: string): void
}

/** Funciones › «Partes de la canción» (docs/ux/06, propuesta 052). */
export function SeccionPartesCancion({
  partes,
  offsetMs,
  editable,
  sugerir,
  ir
}: PropsPartesCancion) {
  return (
    <>
      <p>{SECCION.ayuda}</p>
      {partes.length > 0 && (
        <div className={estilos.fila} data-partes-cancion="">
          {partes.map((p) => (
            <Boton
              key={p.id}
              variante="fantasma"
              aria-label={SECCION.ir(SECCION.parte(p))}
              onClick={() => ir(p.id)}
            >
              {SECCION.parte(p)} ·{' '}
              {p.inicioMs === null ? SECCION.sinTiempo : minuto(p.inicioMs + offsetMs)}
            </Boton>
          ))}
        </div>
      )}
      <div>
        <Boton
          data-funcion="sugerir-partes"
          aria-disabled={!editable || undefined}
          onClick={() => editable && sugerir()}
        >
          <Icono icono={WandSparkles} />
          {SECCION.sugerir}
        </Boton>
      </div>
    </>
  )
}
