import { useMemo, useState } from 'react'
import { aplicarHallazgos, buscarHallazgos, type Hallazgo } from '@shared/limpiezaLetra'
import { AvisoEnLinea } from '../../componentes/AvisoEnLinea'
import { Boton } from '../../componentes/Boton'
import { TEXTO_LIMPIEZA as T } from './textosPegar'
import estilos from './letra.module.css'

const claveDe = (h: Hallazgo): string => `${h.renglon}:${h.texto}`

/** «Renglones que no parecen cantarse» (spec 05): nada cambia hasta pulsar «Aplicar». */
export function LimpiezaLetra({
  texto,
  onTexto
}: {
  texto: string
  onTexto: (texto: string) => void
}) {
  const hallazgos = useMemo(() => buscarHallazgos(texto), [texto])
  const [abierta, setAbierta] = useState(false)
  const [descartados, setDescartados] = useState<ReadonlySet<string>>(new Set())
  const [hecho, setHecho] = useState<{ antes: string; despues: string; n: number } | null>(null)
  const elegidos = hallazgos.filter((h) => !descartados.has(claveDe(h)))

  if (hecho && hecho.despues === texto) {
    return (
      <AvisoEnLinea tipo="exito">
        {T.hecho(hecho.n)}{' '}
        <Boton
          variante="fantasma"
          onClick={() => {
            setHecho(null)
            onTexto(hecho.antes)
          }}
        >
          {T.deshacer}
        </Boton>
      </AvisoEnLinea>
    )
  }
  if (hallazgos.length === 0) return null
  return (
    <div className={estilos.limpieza}>
      <AvisoEnLinea tipo="info">
        {T.encontrados(hallazgos.length)}{' '}
        <Boton variante="fantasma" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>
          {abierta ? T.ocultar : T.revisar}
        </Boton>
      </AvisoEnLinea>
      {abierta && (
        <>
          <ul className={estilos.hallazgos}>
            {hallazgos.map((h) => {
              const clave = claveDe(h)
              return (
                <li key={clave}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!descartados.has(clave)}
                      onChange={(e) => {
                        const nuevos = new Set(descartados)
                        if (e.target.checked) nuevos.delete(clave)
                        else nuevos.add(clave)
                        setDescartados(nuevos)
                      }}
                    />
                    <span>{h.texto}</span>
                    <span className={estilos.accionHallazgo}>{T.accion[h.tipo](h.veces ?? 0)}</span>
                  </label>
                </li>
              )
            })}
          </ul>
          <Boton
            disabled={elegidos.length === 0}
            onClick={() => {
              const despues = aplicarHallazgos(texto, elegidos)
              setHecho({ antes: texto, despues, n: elegidos.length })
              setAbierta(false)
              onTexto(despues)
            }}
          >
            {T.aplicar(elegidos.length)}
          </Boton>
        </>
      )}
    </div>
  )
}
