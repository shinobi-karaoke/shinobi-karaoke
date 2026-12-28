import { describe, expect, it, vi } from 'vitest'
import { ServicioDirecto, type DepsDirecto } from './directo'

const MB = 1024 * 1024
const datos = Uint8Array.from({ length: 20 * MB }, (_, i) => (i >> 10) % 251)
const pista = (n: string, mime: 'video/mp4' | 'audio/webm') => ({
  url: `https://a.googlevideo.com/${n}`,
  mime,
  agente: 'Agente',
  caduca_s: 100_000
})

function crear(extra: Partial<DepsDirecto> = {}) {
  const resolver = vi.fn(async () => ({
    video: pista('v', 'video/mp4' as const),
    audio: pista('a', 'audio/webm' as const)
  }))
  const pedir = vi.fn(async (_u: unknown, o?: RequestInit) => {
    const [, a, b] = /bytes=(\d+)-(\d+)/.exec(new Headers(o?.headers).get('range')!)!
    const ini = Number(a)
    if (ini >= datos.length) return new Response(null, { status: 416 })
    const trozo = datos.slice(ini, Number(b) + 1)
    return new Response(trozo, {
      status: 206,
      headers: { 'content-range': `bytes ${ini}-${ini + trozo.length - 1}/${datos.length}` }
    })
  })
  const s = new ServicioDirecto({
    resolver,
    fetch: pedir as unknown as typeof fetch,
    ahoraS: () => 0,
    ...extra
  })
  return { s, resolver, pedir }
}

describe('ServicioDirecto', () => {
  it('junta los trozos y solo resuelve una vez', async () => {
    const { s, resolver, pedir } = crear()
    const r = await s.servir('u', 'audio', 'GET', null)
    expect([r.status, r.headers.get('content-type')]).toEqual([200, 'audio/webm'])
    expect(Buffer.from(await r.arrayBuffer()).equals(Buffer.from(datos))).toBe(true)
    expect(pedir).toHaveBeenCalledTimes(3)
    await (await s.servir('u', 'video', 'GET', 'bytes=5-9')).arrayBuffer()
    expect(resolver).toHaveBeenCalledTimes(1)
  })

  it('respeta el rango pedido', async () => {
    const { s } = crear()
    const r = await s.servir('u', 'video', 'GET', `bytes=${10 * MB}-${10 * MB + 99}`)
    expect(r.status).toBe(206)
    expect(r.headers.get('content-range')).toBe(`bytes ${10 * MB}-${10 * MB + 99}/${datos.length}`)
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(datos.slice(10 * MB, 10 * MB + 100))
    expect((await s.servir('u', 'video', 'GET', `bytes=${30 * MB}-`)).status).toBe(416)
  })

  it('vuelve a resolver si caducan o dejan de valer', async () => {
    let ahora = 0
    const { s, resolver, pedir } = crear({ ahoraS: () => ahora })
    await s.servir('u', 'video', 'HEAD', null)
    ahora = 99_000
    await s.servir('u', 'video', 'HEAD', null)
    expect(resolver).toHaveBeenCalledTimes(2)
    ahora = 0
    pedir.mockResolvedValueOnce(new Response(null, { status: 403 }))
    expect((await s.servir('u', 'video', 'HEAD', null)).status).toBe(200)
    expect(resolver).toHaveBeenCalledTimes(3)
  })

  it('no pide nada fuera de los servidores de video, tampoco por una redirección', async () => {
    const fuera = { ...pista('v', 'video/mp4' as const), url: 'https://googlevideo.com.malo.com/x' }
    const a = crear({ resolver: async () => ({ video: fuera, audio: fuera }) as never })
    expect((await a.s.servir('u', 'video', 'GET', null)).status).toBe(502)
    expect(a.pedir).not.toHaveBeenCalled()
    const b = crear()
    b.pedir.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/' } })
    )
    expect((await b.s.servir('u', 'video', 'GET', null)).status).toBe(502)
    expect(b.pedir).toHaveBeenCalledTimes(1)
  })
})
