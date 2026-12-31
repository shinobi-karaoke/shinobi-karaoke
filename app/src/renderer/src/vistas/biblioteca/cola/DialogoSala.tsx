import { useEffect, useId, useState } from 'react'
import type { AjustesSala, EstadoSala } from '@shared/sala'
import { AvisoEnLinea } from '../../../componentes/AvisoEnLinea'
import { Boton } from '../../../componentes/Boton'
import { Dialogo } from '../../../componentes/Dialogo'
import { CodigoQr } from '../../../sala/CodigoQr'
import { SelectorSalidaKaraoke } from '../../../salidaAudio/SelectorSalida'
import { SAL } from '../../../salidaAudio/textos'
import { ORG } from '../../../sala/textos'
import type { useSala } from '../../../sala/useSala'
import estilos from './dialogoSala.module.css'

const sinError = (p: Promise<unknown>): void => void p.catch(() => undefined)

type Peticion = Pick<EstadoSala, 'youtube' | 'videos'>

interface Props {
  sala: ReturnType<typeof useSala>
  alCerrar(): void
}

/** «Pedir canciones desde el celular» (docs/ux/12, ADR 0038): abrir la sala, el QR y las peticiones. */
export function DialogoSala({ sala, alCerrar }: Props) {
  const { estado } = sala
  const [abriendo, setAbriendo] = useState(false)
  const [error, setError] = useState(false)
  const [elegido, setElegido] = useState<string | null>(null)
  const enlace = estado && (estado.enlaces.find((e) => e === elegido) ?? estado.enlaces[0])
  // Antes de abrir se elige sobre lo recordado de la última vez.
  const [previa, setPrevia] = useState<Peticion | null>(null)
  useEffect(() => {
    let vivo = true
    void window.shinobi.config.obtener().then(
      (c) =>
        vivo &&
        setPrevia({
          ...c.sala,
          youtube: c.aviso_youtube_aceptado === null ? null : c.sala.youtube
        }),
      () => undefined
    )
    return () => {
      vivo = false
    }
  }, [])
  const elegir = (c: AjustesSala): void => {
    const { youtube, videos } = c
    const cambio = { ...(youtube !== undefined && { youtube }), ...(videos && { videos }) }
    setPrevia((p) => p && { ...p, ...cambio })
    sinError(window.shinobi.config.actualizar({ sala: cambio }))
  }
  const abrir = async () => {
    setAbriendo(true)
    setError(false)
    try {
      await window.shinobi.sala.abrir()
    } catch {
      setError(true)
    }
    setAbriendo(false)
  }
  const visible = (e: string): string => new URL(e).host
  return (
    <Dialogo
      abierto
      titulo={ORG.titulo}
      ancho="40rem"
      onCancelar={alCerrar}
      acciones={
        estado ? (
          <>
            <Boton onClick={() => sinError(window.shinobi.sala.cerrar())}>{ORG.cerrarSala}</Boton>
            <Boton variante="primario" onClick={alCerrar}>
              {ORG.listo}
            </Boton>
          </>
        ) : (
          <>
            <Boton onClick={alCerrar}>Cancelar</Boton>
            <Boton
              variante="primario"
              data-abrir-sala
              disabled={abriendo}
              onClick={() => void abrir()}
            >
              {abriendo ? ORG.abriendo : ORG.abrir}
            </Boton>
          </>
        )
      }
      enfoqueInicial="[data-abrir-sala]"
    >
      <div className={estilos.cuerpo}>
        {!estado && (
          <>
            <p>{ORG.intro}</p>
            {previa && <OpcionesPeticion valor={previa} alCambiar={elegir} />}
            <SelectorSalidaKaraoke ayuda={SAL.karaokeAyuda} />
            <p className={estilos.nota}>{ORG.permiso}</p>
            <p className={estilos.nota}>{ORG.privacidad}</p>
            {error && <AvisoEnLinea tipo="error">{ORG.error}</AvisoEnLinea>}
          </>
        )}
        {estado && !enlace && <AvisoEnLinea tipo="error">{ORG.sinRed}</AvisoEnLinea>}
        {estado && enlace && (
          <>
            <div className={estilos.acceso}>
              <CodigoQr texto={enlace} className={estilos.qr} />
              <div className={estilos.datos}>
                <p className="t-cuerpo-fuerte">{ORG.escanea}</p>
                <p>
                  {estado.enlaces.length > 1 ? (
                    <label>
                      {ORG.direccion}{' '}
                      <select value={enlace} onChange={(e) => setElegido(e.target.value)}>
                        {estado.enlaces.map((e) => (
                          <option key={e} value={e}>
                            {visible(e)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <span className={estilos.direccion}>{visible(enlace)}</span>
                  )}
                </p>
                <p>
                  {ORG.codigo} <strong className={estilos.codigo}>{estado.codigo}</strong>
                </p>
                <p className={estilos.nota}>{ORG.noEntra}</p>
              </div>
            </div>
            <label className={estilos.casilla}>
              <input
                type="checkbox"
                checked={estado.acepta}
                onChange={(e) =>
                  sinError(window.shinobi.sala.configurar({ acepta: e.target.checked }))
                }
              />
              {ORG.acepta}
            </label>
            <label className={estilos.casilla}>
              <input
                type="checkbox"
                checked={estado.modo === 'aprobar'}
                onChange={(e) =>
                  sinError(
                    window.shinobi.sala.configurar({
                      modo: e.target.checked ? 'aprobar' : 'directo'
                    })
                  )
                }
              />
              {ORG.aprobar}
            </label>
            <OpcionesPeticion
              valor={estado}
              alCambiar={(c) => sinError(window.shinobi.sala.configurar(c))}
            />
            <SelectorSalidaKaraoke ayuda={SAL.karaokeAyuda} />
            {estado.preparando.length > 0 && (
              <section>
                <h3 className="t-pequeno">{ORG.preparando}</h3>
                <ul className={estilos.lista}>
                  {estado.preparando.map((p) => (
                    <li key={p.id}>
                      <span>
                        <strong>{p.titulo}</strong>
                        <span className={estilos.nota}> · {p.nombre}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {estado.peticiones.length > 0 && (
              <section>
                <h3 className="t-pequeno">{ORG.peticiones}</h3>
                <ul className={estilos.lista}>
                  {estado.peticiones.map((p) => (
                    <li key={p.id}>
                      <span>
                        <strong>{p.titulo}</strong> — {p.artista}
                        <span className={estilos.nota}> · {p.nombre}</span>
                      </span>
                      <Boton
                        aria-label={ORG.rechazarDe(p.titulo, p.nombre)}
                        onClick={() => sinError(window.shinobi.sala.resolver(p.id, false))}
                      >
                        {ORG.rechazar}
                      </Boton>
                      <Boton
                        variante="primario"
                        aria-label={ORG.aceptarDe(p.titulo, p.nombre)}
                        onClick={() => sinError(window.shinobi.sala.resolver(p.id, true))}
                      >
                        {ORG.aceptar}
                      </Boton>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h3 className="t-pequeno">
                {estado.invitados.length === 0 ? ORG.nadie : ORG.personas(estado.invitados.length)}
              </h3>
              <ul className={estilos.lista}>
                {estado.invitados.map((i) => (
                  <li key={i.id}>
                    <span>{i.nombre}</span>
                    <Boton
                      variante="fantasma"
                      aria-label={ORG.sacarDe(i.nombre)}
                      onClick={() => sinError(window.shinobi.sala.expulsar(i.id))}
                    >
                      {ORG.sacar}
                    </Boton>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </Dialogo>
  )
}

/** Qué se puede pedir y qué se hace con los videos; igual antes y después de abrir la sala. */
function OpcionesPeticion({
  valor,
  alCambiar
}: {
  valor: Peticion
  alCambiar(cambio: AjustesSala): void
}) {
  if (valor.youtube === null) return <p className={estilos.nota}>{ORG.youtubeSinAviso}</p>
  return (
    <>
      <Grupo
        titulo={ORG.pedibles}
        opciones={ORG.pediblesOpciones}
        valor={valor.youtube ? 'youtube' : 'lista'}
        alElegir={(v) => alCambiar({ youtube: v === 'youtube' })}
      />
      {valor.youtube && (
        <Grupo
          titulo={ORG.videos}
          opciones={ORG.videosOpciones}
          valor={valor.videos}
          alElegir={(videos) => alCambiar({ videos })}
        />
      )}
    </>
  )
}

function Grupo<T extends string>({
  titulo,
  opciones,
  valor,
  alElegir
}: {
  titulo: string
  opciones: Record<T, readonly [string, string]>
  valor: T
  alElegir(valor: T): void
}) {
  const id = useId()
  return (
    <fieldset className={estilos.grupo}>
      <legend className="t-cuerpo-fuerte">{titulo}</legend>
      {(Object.keys(opciones) as T[]).map((v) => (
        <div key={v} className={estilos.opcion}>
          <input
            id={`${id}-${v}`}
            type="radio"
            name={id}
            checked={valor === v}
            aria-describedby={`${id}-${v}-ayuda`}
            onChange={() => alElegir(v)}
          />
          <div>
            <label htmlFor={`${id}-${v}`}>{opciones[v][0]}</label>
            <p id={`${id}-${v}-ayuda`} className={estilos.nota}>
              {opciones[v][1]}
            </p>
          </div>
        </div>
      ))}
    </fieldset>
  )
}
