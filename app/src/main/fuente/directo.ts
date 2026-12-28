import type { ResultadoResolverYoutube } from '../../shared/protocolo'
import { interpretarRango } from '../medios'

/** Trozo que se pide de una vez: YouTube frena las lecturas largas. */
const TROZO = 8 * 1024 * 1024
/** Se renuevan un poco antes de caducar, para que no falle una canción a medias. */
const MARGEN_S = 30 * 60
const MAX_REDIRECCIONES = 3
const MAX_GUARDADAS = 50

export type PistaDirecta = 'video' | 'audio'
export interface DepsDirecto {
  /** Comando `resolver-youtube` del worker. */
  resolver(url: string): Promise<ResultadoResolverYoutube>
  fetch?: typeof fetch
  ahoraS?: () => number
  /** Solo para pruebas: qué direcciones se pueden pedir. */
  permitida?: (url: URL) => boolean
}

const esDeYoutube = (u: URL): boolean =>
  u.protocol === 'https:' &&
  (u.hostname === 'googlevideo.com' || u.hostname.endsWith('.googlevideo.com'))

/** Karaokes de YouTube sin descargar (ADR 0042): resuelve las direcciones y sirve sus bytes. */
export class ServicioDirecto {
  private readonly guardadas = new Map<string, Promise<ResultadoResolverYoutube>>()

  constructor(private readonly deps: DepsDirecto) {}

  /** Con antelación, para que la siguiente de la cola empiece sin espera. */
  preparar(url: string): void {
    void this.direcciones(url).catch(() => undefined)
  }

  async servir(
    url: string,
    pista: PistaDirecta,
    metodo: string,
    cabeceraRango: string | null,
    cabeceras: Record<string, string> = {}
  ): Promise<Response> {
    try {
      return await this.abrir(url, pista, metodo, cabeceraRango, cabeceras)
    } catch {
      return new Response('No disponible', { status: 502, headers: cabeceras })
    }
  }

  private async abrir(
    url: string,
    pista: PistaDirecta,
    metodo: string,
    cabeceraRango: string | null,
    cabeceras: Record<string, string>
  ): Promise<Response> {
    const pedido = Number(/^bytes=(\d+)-/.exec(cabeceraRango ?? '')?.[1] ?? 0)
    let datos = await this.direcciones(url)
    let primero = await this.trozo(datos[pista], pedido)
    if (primero.status === 403 || primero.status === 410) {
      // Dejó de valer antes de tiempo (cambio de red, por ejemplo): se resuelve otra vez.
      this.guardadas.delete(url)
      datos = await this.direcciones(url)
      primero = await this.trozo(datos[pista], pedido)
    }
    const total = Number(/\/(\d+)$/.exec(primero.headers.get('content-range') ?? '')?.[1])
    const rango = primero.status === 416 ? 'invalido' : interpretarRango(cabeceraRango, total)
    if (rango === 'invalido') {
      await primero.body?.cancel()
      return new Response(null, { status: 416, headers: cabeceras })
    }
    if (primero.status !== 206 || !primero.body || !Number.isSafeInteger(total)) {
      await primero.body?.cancel()
      throw new Error(`HTTP ${primero.status}`)
    }
    const inicio = rango?.inicio ?? 0
    const fin = rango?.fin ?? total - 1
    const salida = new Headers({
      ...cabeceras,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': datos[pista].mime,
      'Content-Length': String(fin - inicio + 1)
    })
    if (rango) salida.set('Content-Range', `bytes ${inicio}-${fin}/${total}`)
    const status = rango ? 206 : 200
    if (metodo === 'HEAD' || inicio !== pedido) {
      await primero.body.cancel()
      // Un rango por el final (`bytes=-n`) no lo usa el reproductor.
      return new Response(null, { status: metodo === 'HEAD' ? status : 416, headers: salida })
    }
    return new Response(this.flujo(datos[pista], primero.body, inicio, fin), {
      status,
      headers: salida
    })
  }

  /** Encadena trozos a medida que se leen; al cancelar no se pide nada más. */
  private flujo(
    pista: ResultadoResolverYoutube['video'],
    primero: ReadableStream<Uint8Array>,
    inicio: number,
    fin: number
  ): ReadableStream<Uint8Array> {
    let lector = primero.getReader()
    let pos = inicio
    return new ReadableStream<Uint8Array>(
      {
        pull: async (salida) => {
          for (;;) {
            const { done, value } = await lector.read()
            if (!done) {
              const util = value.subarray(0, fin + 1 - pos)
              pos += util.length
              if (util.length > 0) salida.enqueue(util)
              if (pos > fin) {
                salida.close()
                await lector.cancel().catch(() => undefined)
              }
              if (util.length > 0 || pos > fin) return
              continue
            }
            const r = await this.trozo(pista, pos)
            if (r.status !== 206 || !r.body) throw new Error(`HTTP ${r.status}`)
            lector = r.body.getReader()
          }
        },
        cancel: () => lector.cancel()
      },
      { highWaterMark: 0 }
    )
  }

  private async trozo(pista: ResultadoResolverYoutube['video'], desde: number): Promise<Response> {
    const pedir = this.deps.fetch ?? fetch
    let url = new URL(pista.url)
    for (let i = 0; i <= MAX_REDIRECCIONES; i++) {
      if (!(this.deps.permitida ?? esDeYoutube)(url)) throw new Error('Dirección no permitida')
      const r = await pedir(url, {
        redirect: 'manual',
        headers: {
          Range: `bytes=${desde}-${desde + TROZO - 1}`,
          ...(pista.agente ? { 'User-Agent': pista.agente } : {})
        }
      })
      const destino = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null
      if (destino === null) return r
      await r.body?.cancel()
      url = new URL(destino, url)
    }
    throw new Error('Demasiadas redirecciones')
  }

  private async direcciones(url: string): Promise<ResultadoResolverYoutube> {
    const ahora = (this.deps.ahoraS ?? (() => Date.now() / 1000))()
    const previa = this.guardadas.get(url)
    if (previa) {
      const d = await previa
      if (Math.min(d.video.caduca_s, d.audio.caduca_s) - MARGEN_S > ahora) return d
      if (this.guardadas.get(url) === previa) this.guardadas.delete(url)
    }
    const enCurso = this.guardadas.get(url)
    if (enCurso) return enCurso
    const nueva = this.deps.resolver(url)
    this.guardadas.set(url, nueva)
    nueva.catch(() => {
      if (this.guardadas.get(url) === nueva) this.guardadas.delete(url)
    })
    for (const k of this.guardadas.keys()) {
      if (this.guardadas.size <= MAX_GUARDADAS) break
      this.guardadas.delete(k)
    }
    return nueva
  }
}
