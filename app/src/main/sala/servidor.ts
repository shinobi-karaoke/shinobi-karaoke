import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import {
  buscarVideoSchema,
  entrarSchema,
  ErrorSala,
  pedirSchema,
  pedirVideoSchema,
  retirarSchema,
  type CodigoErrorSala,
  type Sala
} from '../../shared/sala'

/** Servidor de la sala en red local (ADR 0038): la página del celular y sus peticiones. Nada más. */

const MAX_CUERPO = 2048
const FALLOS_POR_MINUTO = 10
const TIPOS: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
}
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
/** Solo direcciones IP: un dominio externo que apunte a la red local no sirve (DNS rebinding). */
const HOST = /^(?:\d{1,3}(?:\.\d{1,3}){3}|localhost)(?::\d{1,5})?$/
const ASSET = /^\/assets\/([A-Za-z0-9_-][A-Za-z0-9._-]*)$/

const ESTADO_HTTP: Partial<Record<CodigoErrorSala, number>> = {
  CODIGO_INCORRECTO: 403,
  DEMASIADOS_INTENTOS: 429,
  FUERA: 401,
  NO_ENCONTRADA: 404
}

export interface OpcionesServidor {
  sala: Sala
  /** Carpeta de la compilación del renderer. */
  dirPagina: string
  host: string
  puerto: number
  ahora?: () => number
}

export async function abrirServidor(o: OpcionesServidor): Promise<{
  puerto: number
  cerrar(): Promise<void>
}> {
  const fallos = new Map<string, { n: number; desde: number }>()
  const ahora = o.ahora ?? Date.now

  const bloqueada = (ip: string): boolean => {
    const f = fallos.get(ip)
    if (f && ahora() - f.desde >= 60_000) fallos.delete(ip)
    return (fallos.get(ip)?.n ?? 0) >= FALLOS_POR_MINUTO
  }

  const api = async (req: IncomingMessage, ruta: string): Promise<unknown> => {
    const token = /^Bearer ([\w-]{1,64})$/.exec(req.headers.authorization ?? '')?.[1] ?? ''
    if (req.method === 'GET') {
      if (ruta === '/api/estado') return o.sala.estadoDe(token)
      if (ruta === '/api/canciones') return o.sala.canciones(token)
      throw new ErrorSala('NO_ENCONTRADA')
    }
    const cuerpo = await leerJson(req)
    if (ruta === '/api/entrar') {
      const ip = req.socket.remoteAddress ?? ''
      if (bloqueada(ip)) throw new ErrorSala('DEMASIADOS_INTENTOS')
      const { codigo, nombre } = validar(entrarSchema, cuerpo)
      try {
        return { token: o.sala.entrar(codigo, nombre) }
      } catch (e) {
        if (e instanceof ErrorSala && e.codigo === 'CODIGO_INCORRECTO') {
          const f = fallos.get(ip) ?? { n: 0, desde: ahora() }
          fallos.set(ip, { ...f, n: f.n + 1 })
        }
        throw e
      }
    }
    if (ruta === '/api/pedir') {
      return { resultado: await o.sala.pedir(token, validar(pedirSchema, cuerpo).cancionId) }
    }
    if (ruta === '/api/buscar') {
      return o.sala.buscarVideos(token, validar(buscarVideoSchema, cuerpo).texto)
    }
    if (ruta === '/api/pedir-video') {
      return { resultado: o.sala.pedirVideo(token, validar(pedirVideoSchema, cuerpo).videoId) }
    }
    if (ruta === '/api/retirar') {
      await o.sala.retirar(token, validar(retirarSchema, cuerpo).id)
      return {}
    }
    throw new ErrorSala('NO_ENCONTRADA')
  }

  const atender = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', CSP)
    const host = req.headers.host ?? ''
    const { origin } = req.headers
    if (!HOST.test(host) || (origin !== undefined && origin !== `http://${host}`)) {
      res.writeHead(403).end()
      return
    }
    const ruta = (req.url ?? '/').split('?')[0]!
    if (ruta.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store')
      if (req.method !== 'GET' && req.method !== 'POST') {
        res.writeHead(405).end()
        return
      }
      const responder = (estado: number, datos: unknown): void => {
        res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(datos))
      }
      try {
        responder(200, await api(req, ruta))
      } catch (e) {
        const codigo = e instanceof ErrorSala ? e.codigo : null
        responder(codigo ? (ESTADO_HTTP[codigo] ?? 409) : 500, { error: codigo ?? 'ERROR' })
      }
      return
    }
    if (req.method !== 'GET') {
      res.writeHead(405).end()
      return
    }
    const asset = ASSET.exec(ruta)?.[1]
    const tipo = asset ? TIPOS[extname(asset)] : ruta === '/' ? 'text/html; charset=utf-8' : null
    const archivo = asset ? join(o.dirPagina, 'assets', asset) : join(o.dirPagina, 'sala.html')
    const datos = tipo ? await readFile(archivo).catch(() => null) : null
    if (!tipo || !datos) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, {
      'Content-Type': tipo,
      'Cache-Control': asset ? 'public, max-age=86400' : 'no-store'
    })
    res.end(datos)
  }

  const servidor = createServer((req, res) => {
    void atender(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    })
  })
  servidor.requestTimeout = 10_000
  servidor.headersTimeout = 5_000
  servidor.maxConnections = 300
  await escuchar(servidor, o.host, o.puerto)
  return {
    puerto: (servidor.address() as AddressInfo).port,
    cerrar: () =>
      new Promise((r) => {
        servidor.close(() => r())
        servidor.closeAllConnections()
      })
  }
}

/** El puerto preferido o, si está ocupado, uno libre. */
async function escuchar(servidor: Server, host: string, puerto: number): Promise<void> {
  const probar = (p: number): Promise<void> =>
    new Promise((ok, error) => {
      servidor.once('error', error)
      servidor.listen(p, host, () => {
        servidor.off('error', error)
        ok()
      })
    })
  try {
    await probar(puerto)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e
    await probar(0)
  }
}

async function leerJson(req: IncomingMessage): Promise<unknown> {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) {
    throw new ErrorSala('NO_VALIDO')
  }
  const trozos: Buffer[] = []
  let total = 0
  for await (const trozo of req) {
    total += (trozo as Buffer).length
    if (total > MAX_CUERPO) throw new ErrorSala('NO_VALIDO')
    trozos.push(trozo as Buffer)
  }
  try {
    return JSON.parse(Buffer.concat(trozos).toString('utf8'))
  } catch {
    throw new ErrorSala('NO_VALIDO')
  }
}

function validar<T>(
  esquema: { safeParse(v: unknown): { success: true; data: T } | { success: false } },
  valor: unknown
): T {
  const r = esquema.safeParse(valor)
  if (!r.success) throw new ErrorSala('NO_VALIDO')
  return r.data
}
