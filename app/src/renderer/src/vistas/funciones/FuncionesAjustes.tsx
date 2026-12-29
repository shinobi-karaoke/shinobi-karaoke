import { useEffect, useRef, useState } from 'react'
import { conRequisitos, type FuncionId } from '@shared/funciones'
import { Boton } from '../../componentes/Boton'
import { Dialogo } from '../../componentes/Dialogo'
import { mostrarToast } from '../../componentes/gestorToasts'
import { SeparacionAjustes } from '../ajustes/SeparacionAjustes'
import estilos from './funciones.module.css'
import { pesoDe, ramGb, tamano } from './modelo'
import { Aptitud, AvanceFunciones, ErrorFunciones, Instalado } from './Piezas'
import { FN, FUNCION } from './textos'
import { useFunciones } from './useFunciones'

/** Ajustes → «Funciones y modelos» (docs/ux/13 §3): añadir y quitar funciones con la app en marcha. */
export function FuncionesAjustes() {
  const { estado, releer } = useFunciones()
  const [quitando, setQuitando] = useState<FuncionId | null>(null)
  const previas = useRef<FuncionId[] | null>(null)
  useEffect(() => {
    if (!estado) return
    const antes = previas.current
    previas.current = estado.instaladas
    for (const f of antes ? estado.instaladas.filter((x) => !antes.includes(x)) : [])
      mostrarToast({ tipo: 'exito', mensaje: FN.lista(FUNCION[f].nombre) })
  }, [estado])
  if (!estado) return <SeparacionAjustes />

  const instalar = (id: FuncionId) =>
    void window.shinobi.funciones.instalar([id]).catch(() => undefined)
  const cancelar = () => void window.shinobi.funciones.cancelar().then(releer, () => undefined)
  const quitar = (id: FuncionId) => {
    setQuitando(null)
    window.shinobi.funciones.quitar(id).then(releer, (e: { codigo?: string }) =>
      mostrarToast({
        tipo: 'error',
        mensaje: e.codigo === 'EN_CURSO' ? FN.quitarEnUso : FN.quitarError
      })
    )
  }
  const dependientes = quitando
    ? estado.instaladas.filter((f) => f !== quitando && conRequisitos([f]).includes(quitando))
    : []

  return (
    <>
      <section className={estilos.bloque} aria-labelledby="aj-funciones-titulo">
        <h2 id="aj-funciones-titulo" className="t-subtitulo">
          {FN.ajTitulo}
        </h2>
        <p className={estilos.ayuda}>{FN.ajAyuda}</p>
        <p className={estilos.ayuda}>
          {FN.equipo(estado.gpu, ramGb(estado), tamano(estado.espacioLibre))}
        </p>
        <ErrorFunciones estado={estado} />
        <div className={estilos.fila}>
          <h3>{FN.motor}</h3>
          <p className={estilos.ayuda}>{FN.motorAyuda}</p>
          <Instalado />
        </div>
        {estado.catalogo
          .filter((f) => f.disponible)
          .map((f) => {
            const { nombre, ayuda } = FUNCION[f.id]
            const instalada = estado.instaladas.includes(f.id)
            const pendiente = estado.pendientes.includes(f.id)
            const enMarcha = pendiente && estado.pendientes[0] === f.id
            const peso = pesoDe(estado, [f.id])
            return (
              <div key={f.id} className={estilos.fila} role="group" aria-label={nombre}>
                <div className={estilos.filaCabeza}>
                  <div className={estilos.cuerpo}>
                    <h3>{nombre}</h3>
                    <p className={estilos.ayuda}>{ayuda}</p>
                    {instalada ? (
                      <Instalado />
                    ) : (
                      !pendiente && <Aptitud valor={f.aptitud} estado={estado} />
                    )}
                    {!instalada && !pendiente && peso.ia > 0 && (
                      <p className={estilos.ayuda}>{FN.incluyeIa(tamano(peso.ia))}</p>
                    )}
                    {pendiente && !enMarcha && <p className={estilos.ayuda}>{FN.enEspera}</p>}
                  </div>
                  {instalada ? (
                    <Boton onClick={() => setQuitando(f.id)}>{FN.quitar}</Boton>
                  ) : pendiente ? (
                    enMarcha && <Boton onClick={cancelar}>{FN.cancelar}</Boton>
                  ) : (
                    <Boton onClick={() => instalar(f.id)}>
                      {f.aptitud === 'no_recomendado'
                        ? FN.descargarDeTodosModos(tamano(peso.total))
                        : FN.descargar(tamano(peso.total))}
                    </Boton>
                  )}
                </div>
                {enMarcha && <AvanceFunciones estado={estado} />}
              </div>
            )
          })}
      </section>
      {estado.instaladas.includes('separar') && <SeparacionAjustes />}
      <Dialogo
        abierto={quitando !== null}
        titulo={quitando ? FN.quitarTitulo(FUNCION[quitando].nombre) : ''}
        onCancelar={() => setQuitando(null)}
        enfoqueInicial="[data-cancelar]"
        acciones={
          <>
            <Boton data-cancelar onClick={() => setQuitando(null)}>
              {FN.cancelar}
            </Boton>
            <Boton variante="primario" onClick={() => quitando && quitar(quitando)}>
              {FN.quitarBoton}
            </Boton>
          </>
        }
      >
        {quitando && (
          <>
            <p>
              {FN.quitarCuerpo(tamano(estado.catalogo.find((c) => c.id === quitando)?.bytes ?? 0))}{' '}
              {FN.quitarIa}
            </p>
            {dependientes.map((f) => (
              <p key={f}>{FN.quitarDependientes(FUNCION[f].nombre)}</p>
            ))}
          </>
        )}
      </Dialogo>
    </>
  )
}
