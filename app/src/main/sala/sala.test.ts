import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EntradaColaSala, VideoSala } from '../../shared/sala'
import { direccionesLocales, ServicioSala } from './servicio'

let dir: string
let servicio: ServicioSala
let pendientes: EntradaColaSala[]
let codigo: string
let base: URL
let descargas: { video: VideoSala; ok(id: string): void; error(e: Error): void }[]
let disponible: boolean

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'shinobi-sala-'))
  await mkdir(join(dir, 'assets'))
  await writeFile(join(dir, 'sala.html'), '<p>sala</p>')
  await writeFile(join(dir, 'assets', 'a.js'), '1')
  await writeFile(join(dir, 'secreto.js'), 'no')
  pendientes = []
  descargas = []
  disponible = true
  const catalogo = Array.from({ length: 8 }, (_, i) => ({
    id: `c${i}`,
    titulo: `Tema ${i}`,
    artista: 'Alguien',
    duracionMs: 1000
  }))
  servicio = new ServicioSala({
    dirPagina: dir,
    host: '127.0.0.1',
    emitir: () => undefined,
    puerto: {
      catalogo: () => catalogo,
      cola: () => ({ suena: null, pendientes }),
      agregar: async (id, canta) => {
        await new Promise((r) => setTimeout(r, 5))
        const c = catalogo.find((x) => x.id === id)!
        const entrada = {
          id: `e${pendientes.length}-${id}`,
          titulo: c.titulo,
          artista: c.artista,
          canta
        }
        pendientes.push(entrada)
        return entrada.id
      },
      quitar: async (id) => {
        pendientes = pendientes.filter((e) => e.id !== id)
      },
      youtube: {
        disponible: () => disponible,
        buscar: async (texto) => {
          if (texto === 'falla') throw new Error('red')
          return ['aaaaaaaaaaa', 'bbbbbbbbbbb'].map((id) => ({
            id,
            titulo: `${texto} ${id[0]}`,
            canal: 'Canal',
            duracionMs: 1000,
            miniatura: null
          }))
        },
        preparar: (video) =>
          new Promise<string>((ok, error) => descargas.push({ video, ok, error }))
      }
    }
  })
  const e = await servicio.abrir()
  codigo = e.codigo
  base = new URL(e.enlaces[0]!)
})
afterEach(async () => {
  await servicio.cerrar()
  await rm(dir, { recursive: true, force: true })
})

const llamar = async (ruta: string, token = '', cuerpo?: unknown) => {
  const r = await fetch(new URL(ruta, base), {
    method: cuerpo === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) })
  })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { estado: r.status, datos: (await r.json().catch(() => null)) as any }
}
const entrar = async (nombre: string): Promise<string> =>
  (await llamar('/api/entrar', '', { codigo: codigo.toLowerCase(), nombre })).datos.token

describe('sala en red local (ADR 0038)', () => {
  it('entrar, pedir, ver la cola con quién canta y retirar solo lo propio', async () => {
    const ana = await entrar('  Ana  ')
    const otra = await entrar('ana')
    expect((await llamar('/api/canciones', ana)).datos).toHaveLength(8)
    expect((await llamar('/api/pedir', ana, { cancionId: 'c1' })).datos.resultado).toBe('en_cola')
    const vista = (await llamar('/api/estado', otra)).datos
    expect(vista.nombre).toBe('ana 2')
    expect(vista.cola).toEqual([
      { id: 'e0-c1', titulo: 'Tema 1', artista: 'Alguien', canta: 'Ana', mia: false }
    ])
    expect((await llamar('/api/retirar', otra, { id: 'e0-c1' })).datos.error).toBe('NO_ENCONTRADA')
    expect((await llamar('/api/retirar', ana, { id: 'e0-c1' })).estado).toBe(200)
    expect(pendientes).toEqual([])
  })

  it('con aprobación, la canción espera; cerrada, no se admiten; expulsada, queda fuera', async () => {
    const ana = await entrar('Ana')
    servicio.configurar({ modo: 'aprobar' })
    await llamar('/api/pedir', ana, { cancionId: 'c1' })
    await llamar('/api/pedir', ana, { cancionId: 'c2' })
    expect(pendientes).toEqual([])
    const [una, dos] = servicio.estado()!.peticiones
    expect(una).toMatchObject({ titulo: 'Tema 1', nombre: 'Ana' })
    await servicio.resolver(una!.id, true)
    await servicio.resolver(dos!.id, false)
    expect(pendientes.map((e) => e.titulo)).toEqual(['Tema 1'])
    servicio.configurar({ acepta: false })
    const r = await llamar('/api/pedir', ana, { cancionId: 'c3' })
    expect(r.datos.error).toBe('PETICIONES_CERRADAS')
    servicio.expulsar(servicio.estado()!.invitados[0]!.id)
    expect((await llamar('/api/estado', ana)).estado).toBe(401)
  })

  it('cinco canciones por persona, aunque se pidan a la vez', async () => {
    const ana = await entrar('Ana')
    const rs = await Promise.all(
      Array.from({ length: 8 }, (_, i) => llamar('/api/pedir', ana, { cancionId: `c${i}` }))
    )
    expect(rs.filter((r) => r.estado === 200)).toHaveLength(5)
    expect(rs.find((r) => r.estado !== 200)?.datos.error).toBe('LIMITE')
  })

  it('un karaoke de YouTube se descarga y entra solo en la cola con quien lo pidió', async () => {
    const ana = await entrar('Ana')
    const videoId = 'aaaaaaaaaaa'
    // Solo se puede pedir lo que salió en una búsqueda de la sala.
    expect((await llamar('/api/pedir-video', ana, { videoId })).datos.error).toBe(
      'CANCION_NO_DISPONIBLE'
    )
    expect((await llamar('/api/buscar', ana, { texto: 'triste' })).datos).toHaveLength(2)
    expect((await llamar('/api/pedir-video', ana, { videoId })).datos.resultado).toBe('preparando')
    expect((await llamar('/api/estado', ana)).datos.preparando).toMatchObject([
      { titulo: 'triste a', fallo: false }
    ])
    expect(servicio.estado()!.preparando).toMatchObject([{ titulo: 'triste a', nombre: 'Ana' }])
    expect(pendientes).toEqual([])
    descargas[0]!.ok('c3')
    await expect.poll(() => pendientes).toMatchObject([{ titulo: 'Tema 3', canta: 'Ana' }])
    await expect.poll(async () => (await llamar('/api/estado', ana)).datos.preparando).toEqual([])
  })

  it('YouTube: aprobar antes, fallo, retirar, apagarlo y sin aviso aceptado', async () => {
    const ana = await entrar('Ana')
    await llamar('/api/buscar', ana, { texto: 'x' })
    servicio.configurar({ modo: 'aprobar' })
    const videoId = 'bbbbbbbbbbb'
    expect((await llamar('/api/pedir-video', ana, { videoId })).datos.resultado).toBe('esperando')
    expect(descargas).toHaveLength(0)
    await servicio.resolver(servicio.estado()!.peticiones[0]!.id, true)
    expect(descargas).toHaveLength(1)
    descargas[0]!.error(new Error('no'))
    await expect
      .poll(async () => (await llamar('/api/estado', ana)).datos.preparando[0]?.fallo)
      .toBe(true)
    const { id } = (await llamar('/api/estado', ana)).datos.preparando[0]
    expect((await llamar('/api/retirar', ana, { id })).estado).toBe(200)
    // Retirada mientras se descarga: no llega a la cola.
    servicio.configurar({ modo: 'directo' })
    await llamar('/api/pedir-video', ana, { videoId })
    const otra = (await llamar('/api/estado', ana)).datos.preparando[0].id
    await llamar('/api/retirar', ana, { id: otra })
    descargas[1]!.ok('c1')
    await new Promise((r) => setTimeout(r, 30))
    expect(pendientes).toEqual([])
    expect((await llamar('/api/buscar', ana, { texto: 'falla' })).datos.error).toBe(
      'BUSQUEDA_FALLIDA'
    )
    servicio.configurar({ youtube: false })
    expect((await llamar('/api/pedir-video', ana, { videoId })).datos.error).toBe('SIN_YOUTUBE')
    disponible = false
    expect(servicio.estado()!.youtube).toBeNull()
  })

  it('sin token no se ve nada, y diez códigos fallidos bloquean', async () => {
    expect((await llamar('/api/estado')).estado).toBe(401)
    expect((await llamar('/api/canciones', 'x')).estado).toBe(401)
    for (let i = 0; i < 10; i++) {
      const r = await llamar('/api/entrar', '', { codigo: 'AAAAAA', nombre: 'x' })
      expect(r.estado).toBe(403)
    }
    expect((await llamar('/api/entrar', '', { codigo, nombre: 'x' })).estado).toBe(429)
  })

  it('solo entrega la página y sus archivos, y rechaza otros hosts, orígenes y cuerpos grandes', async () => {
    const pedir = (
      path: string,
      headers: Record<string, string> = {},
      method = 'GET',
      cuerpo = ''
    ) =>
      new Promise<number>((ok, error) => {
        const r = request(
          { host: base.hostname, port: base.port, path, headers, method },
          (res) => {
            res.resume()
            ok(res.statusCode!)
          }
        )
        r.on('error', error)
        r.end(cuerpo)
      })
    expect(await pedir('/')).toBe(200)
    expect(await pedir('/assets/a.js')).toBe(200)
    for (const p of [
      '/secreto.js',
      '/assets/../secreto.js',
      '/assets/%2e%2e/secreto.js',
      '/index.html'
    ])
      expect(await pedir(p), p).toBe(404)
    expect(await pedir('/', { Host: 'malo.example' })).toBe(403)
    expect(await pedir('/api/estado', { Origin: 'http://malo.example' })).toBe(403)
    const json = { 'Content-Type': 'application/json' }
    expect(await pedir('/api/entrar', json, 'POST', `"${'x'.repeat(5000)}"`)).toBe(409)
    expect(await pedir('/api/entrar', { 'Content-Type': 'text/plain' }, 'POST', '{}')).toBe(409)
  })

  it('al cerrarla, el puerto deja de responder', async () => {
    await servicio.cerrar()
    expect(servicio.estado()).toBeNull()
    await expect(fetch(base)).rejects.toThrow()
  })

  it('la dirección de la red de casa va antes que las virtuales', () => {
    const d = (address: string) => [{ address, family: 'IPv4', internal: false }] as never
    expect(
      direccionesLocales({
        'vEthernet (WSL)': d('172.20.0.1'),
        VMware: d('192.168.56.1'),
        'Wi-Fi': d('192.168.1.7'),
        sinRed: d('169.254.3.3')
      })
    ).toEqual(['192.168.1.7', '192.168.56.1', '172.20.0.1'])
  })
})
