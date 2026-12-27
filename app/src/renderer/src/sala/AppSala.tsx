import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { normalizarBusqueda } from '@shared/busqueda'
import {
  cancionSalaSchema,
  ERRORES_SALA,
  estadoInvitadoSchema,
  MAX_NOMBRE,
  MAX_TEXTO_BUSQUEDA,
  normalizarCodigo,
  type CancionSala,
  type CodigoErrorSala,
  type EstadoInvitado,
  type VideoSala,
  videoSalaSchema
} from '@shared/sala'
import { Logo } from '../componentes/Logo'
import { ERROR_SALA, SALA } from './textos'
import estilos from './sala.module.css'

const INTERVALO_MS = 2000
const DURACION_AVISO_MS = 5000
const CLAVE_TOKEN = 'sala-token'
const CLAVE_NOMBRE = 'sala-nombre'

class ErrorApi extends Error {
  constructor(readonly codigo: CodigoErrorSala | null) {
    super(codigo ?? 'red')
  }
}

async function llamar(ruta: string, token: string, cuerpo?: unknown): Promise<unknown> {
  const r = await fetch(`/api/${ruta}`, {
    method: cuerpo === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) })
  }).catch(() => {
    throw new ErrorApi(null)
  })
  const datos = (await r.json().catch(() => null)) as { error?: string } | null
  if (r.ok) return datos
  throw new ErrorApi(ERRORES_SALA.find((c) => c === datos?.error) ?? 'NO_VALIDO')
}

/** El navegador puede tener el almacenamiento bloqueado: la sala funciona igual. */
const guardado = {
  leer(clave: string): string {
    try {
      return sessionStorage.getItem(clave) ?? ''
    } catch {
      return ''
    }
  },
  poner(clave: string, valor: string): void {
    try {
      sessionStorage.setItem(clave, valor)
    } catch {
      // Sin almacenamiento, al recargar se vuelve a entrar.
    }
  }
}

/** Página del celular (docs/ux/11, ADR 0038): entrar, pedir canciones y ver la cola. */
export function AppSala() {
  const [token, setToken] = useState(() => guardado.leer(CLAVE_TOKEN))
  const [fuera, setFuera] = useState(false)
  const salir = useCallback(() => {
    guardado.poner(CLAVE_TOKEN, '')
    setToken('')
    setFuera(true)
  }, [])
  return (
    <div className={estilos.pagina}>
      <header className={estilos.cabecera}>
        <Logo className={estilos.logo} />
      </header>
      {token ? (
        <Dentro token={token} alSalir={salir} />
      ) : (
        <Entrar
          aviso={fuera ? SALA.terminada : null}
          alEntrar={(t) => {
            guardado.poner(CLAVE_TOKEN, t)
            setFuera(false)
            setToken(t)
          }}
        />
      )}
    </div>
  )
}

function Entrar({ aviso, alEntrar }: { aviso: string | null; alEntrar(token: string): void }) {
  const [codigo, setCodigo] = useState(() => normalizarCodigo(location.hash.slice(1)))
  const [nombre, setNombre] = useState(() => guardado.leer(CLAVE_NOMBRE))
  const [error, setError] = useState<string | null>(null)
  const [entrando, setEntrando] = useState(false)
  // Con el código del QR solo falta el nombre.
  const [pedirCodigo] = useState(() => codigo === '')
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (entrando) return
    setEntrando(true)
    setError(null)
    try {
      const { token } = (await llamar('entrar', '', { codigo, nombre })) as { token: string }
      guardado.poner(CLAVE_NOMBRE, nombre)
      alEntrar(token)
    } catch (err) {
      const c = err instanceof ErrorApi ? err.codigo : null
      setError(c ? ERROR_SALA[c] : SALA.sinConexion)
      setEntrando(false)
    }
  }
  return (
    <main className={estilos.entrar}>
      <h1 className="t-titulo">{SALA.titulo}</h1>
      {aviso && !error && (
        <p role="status" className={estilos.aviso}>
          {aviso}
        </p>
      )}
      <form onSubmit={(e) => void enviar(e)} noValidate>
        {(pedirCodigo || error === ERROR_SALA.CODIGO_INCORRECTO) && (
          <label>
            {SALA.codigo}
            <input
              value={codigo}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={12}
              onChange={(e) => setCodigo(e.target.value)}
            />
          </label>
        )}
        <label>
          {SALA.nombre}
          <input
            value={nombre}
            autoComplete="given-name"
            maxLength={MAX_NOMBRE}
            aria-describedby="sala-nombre-ayuda"
            onChange={(e) => setNombre(e.target.value)}
          />
        </label>
        <p id="sala-nombre-ayuda" className={estilos.nota}>
          {SALA.nombreAyuda}
        </p>
        {error && (
          <p role="alert" className={estilos.error}>
            {error}
          </p>
        )}
        <button type="submit" className={estilos.primario} disabled={entrando}>
          {entrando ? SALA.entrando : SALA.entrar}
        </button>
      </form>
    </main>
  )
}

const minutos = (ms: number): string =>
  `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

function Dentro({ token, alSalir }: { token: string; alSalir(): void }) {
  const [estado, setEstado] = useState<EstadoInvitado | null>(null)
  const [canciones, setCanciones] = useState<CancionSala[] | null>(null)
  const [pestana, setPestana] = useState<'canciones' | 'youtube' | 'cola'>('canciones')
  const [texto, setTexto] = useState('')
  const [textoVideo, setTextoVideo] = useState('')
  const [videos, setVideos] = useState<VideoSala[] | null>(null)
  const [conexion, setConexion] = useState(true)
  const [mensaje, setMensaje] = useState<{ texto: string; error: boolean } | null>(null)
  const [ocupada, setOcupada] = useState<string | null>(null)
  const catalogo = useRef<number | null>(null)

  const refrescar = useCallback(async () => {
    try {
      const e = estadoInvitadoSchema.parse(await llamar('estado', token))
      if (e.catalogo !== catalogo.current) {
        setCanciones(cancionSalaSchema.array().parse(await llamar('canciones', token)))
        catalogo.current = e.catalogo
      }
      setEstado(e)
      setConexion(true)
    } catch (err) {
      if (err instanceof ErrorApi && err.codigo === 'FUERA') alSalir()
      else setConexion(false)
    }
  }, [alSalir, token])

  useEffect(() => {
    let activo = true
    let reloj: ReturnType<typeof setTimeout>
    const vuelta = async () => {
      // En segundo plano no se gasta batería.
      if (!document.hidden) await refrescar()
      if (activo) reloj = setTimeout(() => void vuelta(), INTERVALO_MS)
    }
    void vuelta()
    const alVolver = () => {
      if (!document.hidden) void refrescar()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      activo = false
      clearTimeout(reloj)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [refrescar])

  // El aviso tapa el final de la lista: se quita solo.
  useEffect(() => {
    if (!mensaje) return
    const reloj = setTimeout(() => setMensaje(null), DURACION_AVISO_MS)
    return () => clearTimeout(reloj)
  }, [mensaje])

  const visibles = useMemo(() => {
    const buscado = normalizarBusqueda(texto)
    return (canciones ?? []).filter((c) =>
      normalizarBusqueda(`${c.titulo} ${c.artista}`).includes(buscado)
    )
  }, [canciones, texto])

  const hacer = async (id: string, accion: () => Promise<string | null>) => {
    if (ocupada) return
    setOcupada(id)
    try {
      const dicho = await accion()
      setMensaje(dicho ? { texto: dicho, error: false } : null)
    } catch (err) {
      const c = err instanceof ErrorApi ? err.codigo : null
      setMensaje({ texto: c ? ERROR_SALA[c] : SALA.sinConexion, error: true })
    }
    await refrescar()
    setOcupada(null)
  }
  const pedir = (c: CancionSala) =>
    void hacer(c.id, async () => {
      const r = (await llamar('pedir', token, { cancionId: c.id })) as { resultado: string }
      return r.resultado === 'esperando' ? SALA.enviada(c.titulo) : SALA.pedida(c.titulo)
    })
  const buscarVideos = (e: FormEvent) => {
    e.preventDefault()
    const buscado = textoVideo.trim()
    if (!buscado) return
    void hacer('buscar', async () => {
      setVideos(videoSalaSchema.array().parse(await llamar('buscar', token, { texto: buscado })))
      return null
    })
  }
  const pedirVideo = (v: VideoSala) =>
    void hacer(v.id, async () => {
      const r = (await llamar('pedir-video', token, { videoId: v.id })) as { resultado: string }
      return r.resultado === 'esperando'
        ? SALA.enviada(v.titulo)
        : estado?.videos === 'reproducir'
          ? SALA.abriendoVideo(v.titulo)
          : SALA.preparandoVideo(v.titulo)
    })
  const retirar = (id: string) =>
    void hacer(id, async () => {
      await llamar('retirar', token, { id })
      return null
    })

  if (!estado) {
    return (
      <main className={estilos.entrar}>
        <p role="status">{conexion ? SALA.entrando : SALA.sinConexion}</p>
      </main>
    )
  }
  const total = estado.cola.length + estado.esperando.length + estado.preparando.length
  // Si quien organiza lo apaga, la pestaña desaparece.
  const vista = pestana === 'youtube' && !estado.youtube ? 'canciones' : pestana
  const fila = (
    e: { id: string; titulo: string; artista: string; canta?: string; mia?: boolean },
    quitable: boolean
  ) => (
    <li key={e.id} className={e.mia ? estilos.mia : undefined}>
      <span className={estilos.textos}>
        <strong>{e.titulo}</strong>
        <span>{e.artista}</span>
        {e.canta && <span className={estilos.canta}>{SALA.canta(e.canta)}</span>}
      </span>
      {quitable && (
        <button
          type="button"
          disabled={ocupada !== null}
          aria-label={SALA.retirarDe(e.titulo)}
          onClick={() => retirar(e.id)}
        >
          {SALA.retirar}
        </button>
      )}
    </li>
  )
  return (
    <main className={estilos.dentro}>
      <h1 className="t-subtitulo">{SALA.hola(estado.nombre)}</h1>
      {!conexion && (
        <p role="status" className={estilos.aviso}>
          {SALA.sinConexion}
        </p>
      )}
      {!estado.acepta && <p className={estilos.aviso}>{SALA.cerradas}</p>}
      <div className={estilos.pestanas} role="group" aria-label={SALA.titulo}>
        <button
          type="button"
          aria-pressed={vista === 'canciones'}
          onClick={() => setPestana('canciones')}
        >
          {SALA.canciones}
        </button>
        {estado.youtube && (
          <button
            type="button"
            aria-pressed={vista === 'youtube'}
            onClick={() => setPestana('youtube')}
          >
            {SALA.youtube}
          </button>
        )}
        <button type="button" aria-pressed={vista === 'cola'} onClick={() => setPestana('cola')}>
          {SALA.cola} · {total}
        </button>
      </div>
      {vista === 'youtube' ? (
        <>
          <form className={estilos.busquedaVideo} role="search" onSubmit={buscarVideos}>
            <input
              type="search"
              className={estilos.buscador}
              value={textoVideo}
              maxLength={MAX_TEXTO_BUSQUEDA}
              placeholder={SALA.buscarVideo}
              aria-label={SALA.buscarVideo}
              onChange={(e) => setTextoVideo(e.target.value)}
            />
            <button type="submit" className={estilos.primario} disabled={ocupada !== null}>
              {ocupada === 'buscar' ? SALA.buscando : SALA.buscarYa}
            </button>
          </form>
          <p className={estilos.nota}>
            {videos?.length === 0 ? SALA.sinVideos : SALA.youtubeAyuda}
          </p>
          <ul className={estilos.lista}>
            {videos?.map((v) => (
              <li key={v.id}>
                {v.miniatura && <img className={estilos.miniatura} src={v.miniatura} alt="" />}
                <span className={estilos.textos}>
                  <strong>{v.titulo}</strong>
                  <span>
                    {v.canal} · {minutos(v.duracionMs)}
                  </span>
                </span>
                <button
                  type="button"
                  className={estilos.primario}
                  disabled={!estado.acepta || ocupada !== null}
                  aria-label={SALA.pedirDe(v.titulo)}
                  onClick={() => pedirVideo(v)}
                >
                  {SALA.pedir}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : vista === 'canciones' ? (
        <>
          <input
            type="search"
            className={estilos.buscador}
            value={texto}
            placeholder={SALA.buscar}
            aria-label={SALA.buscar}
            onChange={(e) => setTexto(e.target.value)}
          />
          {visibles.length === 0 && (
            <p className={estilos.nota}>
              {canciones?.length ? SALA.sinResultados : SALA.sinCanciones}
            </p>
          )}
          <ul className={estilos.lista}>
            {visibles.map((c) => (
              <li key={c.id}>
                <span className={estilos.textos}>
                  <strong>{c.titulo}</strong>
                  <span>{c.artista}</span>
                </span>
                <button
                  type="button"
                  className={estilos.primario}
                  disabled={!estado.acepta || ocupada !== null}
                  aria-label={SALA.pedirDe(c.titulo)}
                  onClick={() => pedir(c)}
                >
                  {SALA.pedir}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {estado.suena && (
            <section>
              <h2 className="t-pequeno">{SALA.suena}</h2>
              <ul className={estilos.lista}>{fila(estado.suena, false)}</ul>
            </section>
          )}
          {estado.preparando.length > 0 && (
            <section>
              <h2 className="t-pequeno">
                {estado.videos === 'reproducir' ? SALA.abriendo : SALA.preparando}
              </h2>
              <ul className={estilos.lista}>
                {estado.preparando.map((p) =>
                  fila(
                    { id: p.id, titulo: p.titulo, artista: p.fallo ? SALA.fallo : '', mia: true },
                    true
                  )
                )}
              </ul>
            </section>
          )}
          {estado.esperando.length > 0 && (
            <section>
              <h2 className="t-pequeno">{SALA.esperando}</h2>
              <ul className={estilos.lista}>
                {estado.esperando.map((e) => fila({ ...e, mia: true }, true))}
              </ul>
            </section>
          )}
          {estado.cola.length > 0 && (
            <section>
              <h2 className="t-pequeno">{SALA.siguientes}</h2>
              <ol className={estilos.lista}>{estado.cola.map((e) => fila(e, e.mia))}</ol>
            </section>
          )}
          {total === 0 && !estado.suena && <p className={estilos.nota}>{SALA.colaVacia}</p>}
        </>
      )}
      <p
        role="status"
        className={mensaje ? (mensaje.error ? estilos.toastError : estilos.toast) : estilos.oculto}
      >
        {mensaje?.texto}
      </p>
    </main>
  )
}
