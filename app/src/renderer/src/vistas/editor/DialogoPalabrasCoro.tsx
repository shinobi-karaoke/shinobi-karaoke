import { useId, useState } from 'react'
import { entreParentesis, palabrasDeCoro, tokenizarLinea } from '@shared/apoyo'
import type { ElementoLetra, Letra } from '@shared/letra'
import { Boton } from '../../componentes/Boton'
import { Dialogo } from '../../componentes/Dialogo'
import { solapeAlAsignar } from './partes'
import { APOYO } from './textosLetraCompleta'
import estilos from './voz/letraCompleta.module.css'

interface Props {
  letra: Letra
  linea: ElementoLetra
  aplicar(indices: number[]): void
  cerrar(): void
}

/** «Palabras de coro» de una línea (docs/ux/06, ADR 0049): un botón por palabra. */
export function DialogoPalabrasCoro({ letra, linea, aplicar, cerrar }: Props) {
  const idAyuda = useId()
  const palabras = tokenizarLinea(linea.texto)
  const [elegidas, setElegidas] = useState<ReadonlySet<number>>(() =>
    linea.parte === 'coro' ? new Set(palabras.keys()) : new Set(palabrasDeCoro(linea))
  )
  const parentesis = entreParentesis(linea.texto)
  const todas = elegidas.size === palabras.length
  const solape = todas && linea.parte !== 'coro' ? solapeAlAsignar(letra, [linea.id], 'coro') : null
  const alternar = (i: number) => {
    const nuevas = new Set(elegidas)
    if (!nuevas.delete(i)) nuevas.add(i)
    setElegidas(nuevas)
  }
  return (
    <Dialogo
      abierto
      titulo={APOYO.titulo}
      descripcionId={idAyuda}
      onCancelar={cerrar}
      enfoqueInicial="[data-palabra-coro]"
      acciones={
        <>
          <Boton onClick={cerrar}>{APOYO.cancelar}</Boton>
          <Boton
            variante="primario"
            noDisponible={solape === null ? undefined : APOYO.solapa(solape)}
            onClick={() => aplicar([...elegidas])}
          >
            {APOYO.aplicar}
          </Boton>
        </>
      }
    >
      <p id={idAyuda}>{APOYO.ayuda}</p>
      <div className={estilos.palabras}>
        {palabras.map((p, i) => (
          <button
            key={i}
            type="button"
            className={estilos.palabra}
            aria-pressed={elegidas.has(i)}
            data-palabra-coro=""
            onClick={() => alternar(i)}
          >
            {p}
          </button>
        ))}
      </div>
      <div className={estilos.fila}>
        {parentesis.length > 0 && (
          <Boton
            variante="fantasma"
            onClick={() =>
              setElegidas(
                new Set(
                  [...palabras.keys()].filter((i) => parentesis.some(([a, b]) => i >= a && i < b))
                )
              )
            }
          >
            {APOYO.parentesis}
          </Boton>
        )}
        <Boton variante="fantasma" onClick={() => setElegidas(new Set())}>
          {APOYO.ninguna}
        </Boton>
      </div>
      <p aria-live="polite">{solape !== null ? APOYO.solapa(solape) : todas ? APOYO.todas : ''}</p>
    </Dialogo>
  )
}
