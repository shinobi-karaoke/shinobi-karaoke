import { useId } from 'react'
import { conRequisitos, type FuncionId } from '@shared/funciones'
import type { EstadoFuncionesIpc } from '@shared/ipc'
import { AvisoEnLinea } from '../../componentes/AvisoEnLinea'
import { Boton } from '../../componentes/Boton'
import { PA } from '../primer-arranque/textos'
import estilos from './funciones.module.css'
import { alternar, resumir, tamano } from './modelo'
import { Aptitud } from './Piezas'
import { FN, FUNCION } from './textos'

interface Props {
  estado: EstadoFuncionesIpc
  elegidas: FuncionId[]
  alElegir: (ids: FuncionId[]) => void
  alInstalar: () => void
  alComprobar: () => void
  comprobando: boolean
}

/** Cuerpo de la bienvenida (docs/ux/13 §1): para qué sirve, motor básico y funciones opcionales. */
export function BienvenidaFunciones({
  estado,
  elegidas,
  alElegir,
  alInstalar,
  alComprobar,
  comprobando
}: Props) {
  const id = useId()
  const r = resumir(estado, elegidas)
  const falta = r.falta > 0
  const visibles = estado.catalogo.filter((c) => c.disponible)
  return (
    <>
      <section className={estilos.bloque} aria-labelledby={`${id}-usos`}>
        <h2 id={`${id}-usos`} className="t-subtitulo">
          {FN.paraQue}
        </h2>
        <ul className={estilos.usos}>
          {FN.usos.map(([titulo, texto]) => (
            <li key={titulo}>
              <strong>{titulo}</strong>
              <span className={estilos.ayuda}>{texto}</span>
            </li>
          ))}
        </ul>
        <div className={estilos.opcion}>
          <span aria-hidden="true" />
          <span className={estilos.cuerpo}>
            <strong>{FN.motor}</strong>
            <span className={estilos.ayuda}>
              {FN.motorBasta} {FN.motorAyuda}
            </span>
          </span>
          <span className={estilos.cifra}>{tamano(estado.bytesBasico)}</span>
        </div>
      </section>
      <section className={estilos.bloque} aria-labelledby={`${id}-op`}>
        <h2 id={`${id}-op`} className="t-subtitulo">
          {FN.opcionales}
        </h2>
        <p className={estilos.ayuda}>{FN.opcionalesAyuda}</p>
        <ul className={estilos.lista}>
          {visibles.map((f, i) => (
            <li key={f.id}>
              <label className={estilos.opcion}>
                <input
                  type="checkbox"
                  checked={elegidas.includes(f.id)}
                  aria-label={FUNCION[f.id].nombre}
                  aria-describedby={`${id}-${f.id}`}
                  onChange={() => alElegir(alternar(elegidas, f.id))}
                />
                <span className={estilos.cuerpo} id={`${id}-${f.id}`}>
                  <strong>
                    {`${String(i + 1)}. ${FUNCION[f.id].nombre}`}
                    {f.id === 'separar' && (
                      <span className={estilos.etiqueta}>{FN.recomendada}</span>
                    )}
                  </strong>
                  <span className={estilos.ayuda}>{FUNCION[f.id].ayuda}</span>
                  <Aptitud valor={f.aptitud} estado={estado} />
                  {conRequisitos([f.id]).length > 1 && !elegidas.includes('separar') && (
                    <span className={estilos.ayuda}>{FN.anadeLaPrimera}</span>
                  )}
                </span>
                <span className={estilos.cifra}>{tamano(f.bytes)}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>
      <dl className={estilos.resumen}>
        {elegidas.length > 0 && (
          <>
            <div>
              <dt>{FN.elegidas}</dt>
              <dd>{tamano(r.modelos)}</dd>
            </div>
            <div>
              <dt>{FN.iaUnaVez}</dt>
              <dd>{tamano(r.ia)}</dd>
            </div>
          </>
        )}
        <div>
          <dt>{FN.total}</dt>
          <dd>
            <strong>{tamano(r.total)}</strong>
          </dd>
        </div>
        <div>
          <dt>{FN.espacio}</dt>
          <dd>{FN.espacioValor(tamano(r.espacio), tamano(estado.espacioLibre))}</dd>
        </div>
      </dl>
      {falta && (
        <AvisoEnLinea tipo="error">
          <strong>{FN.sinEspacio}</strong> {FN.sinEspacioCuerpo(tamano(r.falta))}
        </AvisoEnLinea>
      )}
      {r.riesgo && (
        <AvisoEnLinea tipo="aviso">
          <strong>{FN.riesgo}</strong> {FN.riesgoCuerpo}
        </AvisoEnLinea>
      )}
      <Boton
        variante="primario"
        tamano="grande"
        cargando={comprobando}
        onClick={falta ? alComprobar : alInstalar}
      >
        {falta
          ? PA.botonComprobar
          : r.riesgo
            ? FN.botonDeTodosModos
            : elegidas.length > 0
              ? FN.botonInstalar
              : FN.botonBasico}
      </Boton>
    </>
  )
}
