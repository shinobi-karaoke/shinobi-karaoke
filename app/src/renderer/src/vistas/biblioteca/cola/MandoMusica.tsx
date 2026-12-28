import { useEffect, useRef, useState } from 'react'
import { Music } from 'lucide-react'
import type { Config } from '@shared/config'
import { normalizarBusqueda } from '@shared/busqueda'
import type { ResumenCancionIpc } from '@shared/ipc'
import { Boton } from '../../../componentes/Boton'
import { CampoTexto } from '../../../componentes/Campos'
import { Deslizador } from '../../../componentes/Deslizador'
import { Dialogo } from '../../../componentes/Dialogo'
import { Icono } from '../../../componentes/Icono'
import { useListas } from '../../../listas/useListas'
import { MUSICA } from '../../../sesion/textos'
import estilos from './panelCola.module.css'

type Musica = Config['musica']
const MAX_RESULTADOS = 6

const sirve = (c: ResumenCancionIpc): boolean =>
  !c.danada && !c.directa && c.pasos?.fuente.estado === 'completado'

/** Lo que suena en la otra pantalla entre canciones (ADR 0045, docs/ux/02). */
export function MandoMusica({ canciones }: { canciones: readonly ResumenCancionIpc[] }) {
  const [musica, setMusica] = useState<Musica | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const { listas } = useListas()
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    let vivo = true
    const leer = (c: Config): void => {
      // Con un cambio de volumen a medio enviar manda el deslizador.
      if (vivo && espera.current === undefined) setMusica(c.musica)
    }
    const baja = window.shinobi.alCambiarConfig(leer)
    void window.shinobi.config.obtener().then(leer, () => undefined)
    return () => {
      vivo = false
      baja()
    }
  }, [])

  if (!musica) return null
  const guardar = (cambio: Partial<Musica>): void => {
    setMusica({ ...musica, ...cambio })
    void window.shinobi.config.actualizar({ musica: cambio }).catch(() => undefined)
  }
  const elegir = (tipo: Musica['tipo'], id: string | null): void => {
    guardar({ tipo, id })
    setAbierto(false)
  }
  const nombre =
    musica.tipo === 'lista'
      ? listas.find((l) => l.id === musica.id)?.nombre
      : musica.tipo === 'cancion'
        ? canciones.find((c) => c.id === musica.id)?.titulo
        : undefined
  const texto = normalizarBusqueda(busqueda)
  const resultados =
    texto === ''
      ? []
      : canciones
          .filter(sirve)
          .filter((c) => normalizarBusqueda(`${c.titulo} ${c.artista}`).includes(texto))
          .slice(0, MAX_RESULTADOS)

  return (
    <div className={estilos.sonidos}>
      <Boton onClick={() => setAbierto(true)}>
        <Icono icono={Music} tamano={16} />
        {MUSICA.boton(nombre ?? null)}
      </Boton>
      {nombre !== undefined && (
        <div className={estilos.sonido}>
          <Icono icono={Music} />
          <span className="t-pequeno">{MUSICA.volumen}</span>
          <Deslizador
            etiqueta={MUSICA.volumenAria}
            valor={musica.volumen}
            textoValor={`${Math.round(musica.volumen * 100)} %`}
            alCambiar={(volumen) => {
              setMusica({ ...musica, volumen })
              clearTimeout(espera.current)
              espera.current = setTimeout(() => {
                espera.current = undefined
                guardar({ volumen })
              }, 150)
            }}
          />
        </div>
      )}
      <Dialogo
        abierto={abierto}
        titulo={MUSICA.titulo}
        onCancelar={() => setAbierto(false)}
        enfoqueInicial="[aria-pressed='true']"
        acciones={<Boton onClick={() => setAbierto(false)}>{MUSICA.cerrar}</Boton>}
      >
        <div className={estilos.canta}>
          <p className={estilos.nota}>{MUSICA.ayuda}</p>
          <div className={estilos.acciones} role="group" aria-label={MUSICA.opciones}>
            <Boton aria-pressed={musica.tipo === 'nada'} onClick={() => elegir('nada', null)}>
              {MUSICA.nada}
            </Boton>
            {listas.map((l) => (
              <Boton
                key={l.id}
                aria-pressed={musica.tipo === 'lista' && musica.id === l.id}
                noDisponible={l.canciones.length === 0 ? MUSICA.vacia : undefined}
                onClick={() => elegir('lista', l.id)}
              >
                {l.nombre}
              </Boton>
            ))}
          </div>
          <CampoTexto
            etiqueta={MUSICA.cancion}
            type="search"
            autoComplete="off"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          {texto !== '' && resultados.length === 0 && (
            <p className={estilos.nota} role="status">
              {MUSICA.sinResultados}
            </p>
          )}
          <div className={estilos.acciones} role="group" aria-label={MUSICA.resultados}>
            {resultados.map((c) => (
              <Boton
                key={c.id}
                aria-pressed={musica.tipo === 'cancion' && musica.id === c.id}
                onClick={() => elegir('cancion', c.id)}
              >
                {c.titulo} — {c.artista}
              </Boton>
            ))}
          </div>
        </div>
      </Dialogo>
    </div>
  )
}
