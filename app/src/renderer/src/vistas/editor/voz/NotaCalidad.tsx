import { Check, Flag, Gauge, Play, TriangleAlert } from 'lucide-react'
import type { Calidad, CalidadResumen } from '@shared/calidad'
import { comoEstabaEscrita, type PalabraDudosa } from '@shared/letras/palabraOida'
import { BarraProgreso } from '../../../componentes/BarraProgreso'
import { Boton } from '../../../componentes/Boton'
import { Icono } from '../../../componentes/Icono'
import { useFunciones } from '../../funciones/useFunciones'
import { minuto, NOTA } from '../textosLetraCompleta'
import { porcentaje, type ProgresoEscucha } from './useEscuchaVoz'
import estilos from './letraCompleta.module.css'

export interface PropsNotaCalidad {
  vigente: CalidadResumen | null
  caducada: boolean
  tramos: Calidad['tramos']
  palabras: NonNullable<Calidad['palabras']>
  /** Sin él (sesión en otra pantalla o sincronizando) la letra no se cambia. */
  editable: boolean
  progreso: ProgresoEscucha | null
  motivo: string | null
  calcular(): void
  cancelar(): void
  escuchar(desdeMs: number, hastaMs: number): void
  /** Palabra comprobada: `usar` la cambia por la oída; si no, se queda y sale de la lista. */
  comprobar(palabra: PalabraDudosa, usar: boolean): void
}

const TRAMOS_A_LA_VISTA = 5
const ICONO = { buena: Check, repasar: Flag, revisar: TriangleAlert } as const

/** Funciones › «Nota de calidad» (docs/ux/06). Sin la función de sincronizar no hay con qué comparar. */
export function NotaCalidad({
  vigente,
  caducada,
  tramos,
  palabras,
  editable,
  progreso,
  motivo,
  calcular,
  cancelar,
  escuchar,
  comprobar
}: PropsNotaCalidad) {
  const { estado } = useFunciones()
  const puede = estado === null || estado.instaladas.includes('sincronizar')
  return (
    <>
      <p>{NOTA.ayuda}</p>
      {vigente && (
        <>
          <p className={estilos.nota} data-nota={vigente.nota}>
            <Icono icono={ICONO[vigente.nota]} tamano={16} />
            <span>
              <strong>{NOTA.nombres[vigente.nota]}</strong> ·{' '}
              {NOTA.detalle(vigente.nota, vigente.revisarMs)}
            </span>
          </p>
          {tramos.length > 0 && (
            <div className={estilos.fila}>
              {tramos.slice(0, TRAMOS_A_LA_VISTA).map((t) => (
                <Boton
                  key={t.desde_ms}
                  variante="fantasma"
                  aria-label={`${NOTA.ir(minuto(t.desde_ms))}${t.motivo ? `. ${NOTA.antes}` : ''}`}
                  onClick={() => escuchar(t.desde_ms, t.hasta_ms)}
                >
                  <Icono icono={Play} tamano={14} />
                  {minuto(t.desde_ms)}
                  {t.motivo && ` · ${NOTA.antes}`}
                </Boton>
              ))}
              {tramos.length > TRAMOS_A_LA_VISTA && (
                <span>{NOTA.mas(tramos.length - TRAMOS_A_LA_VISTA)}</span>
              )}
            </div>
          )}
          {palabras.length > 0 && (
            <>
              <p>{NOTA.comprobar}</p>
              <ul className={estilos.lista}>
                {palabras.slice(0, TRAMOS_A_LA_VISTA).map((p) => (
                  <li key={`${p.ms}:${p.escrita}`} className={estilos.fila}>
                    <Boton
                      variante="fantasma"
                      aria-label={NOTA.irPalabra(minuto(p.ms), p.escrita)}
                      onClick={() => escuchar(p.ms, p.ms + 1500)}
                    >
                      <Icono icono={Play} tamano={14} />
                      {minuto(p.ms)}
                    </Boton>
                    <span>{NOTA.palabra(p.escrita, p.oida)}</span>
                    <Boton
                      aria-disabled={!editable || undefined}
                      onClick={() => editable && comprobar(p, true)}
                    >
                      {NOTA.usar(comoEstabaEscrita(p.escrita, p.oida))}
                    </Boton>
                    <Boton
                      variante="fantasma"
                      aria-label={NOTA.estaBienAria(p.escrita)}
                      aria-disabled={!editable || undefined}
                      onClick={() => editable && comprobar(p, false)}
                    >
                      {NOTA.estaBien}
                    </Boton>
                  </li>
                ))}
              </ul>
              {palabras.length > TRAMOS_A_LA_VISTA && (
                <p>{NOTA.mas(palabras.length - TRAMOS_A_LA_VISTA)}</p>
              )}
            </>
          )}
          {!vigente.segundaEscucha && <p>{NOTA.sinSegunda}</p>}
        </>
      )}
      {caducada && !progreso && <p>{NOTA.caduca}</p>}
      {progreso ? (
        <>
          <p>{NOTA.calculando(porcentaje(progreso))}</p>
          <BarraProgreso
            etiqueta={NOTA.titulo}
            valor={porcentaje(progreso) ?? 0}
            indeterminada={porcentaje(progreso) === null}
          />
          <div>
            <Boton onClick={cancelar}>{NOTA.cancelar}</Boton>
          </div>
        </>
      ) : (
        puede && (
          <div>
            <Boton
              data-funcion="nota-calidad"
              noDisponible={motivo ?? undefined}
              onClick={calcular}
            >
              <Icono icono={Gauge} />
              {vigente || caducada ? NOTA.otra : NOTA.calcular}
            </Boton>
          </div>
        )
      )}
    </>
  )
}
