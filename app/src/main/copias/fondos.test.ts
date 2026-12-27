import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { FondoMedio } from '../../shared'
import { fondosEnUso, guardarPortada } from '../fondos/servicio'
import { dirFondos } from './fondos'
import { validarManifiesto } from './formato'
import {
  ID_A,
  exportarA,
  importarEsperando,
  leerCancionDeDisco,
  montarEquipo,
  sembrarCancion,
  type Equipo
} from './montajeDePrueba'

const equipos: Equipo[] = []
const nuevo = async (): Promise<Equipo> => {
  const e = await montarEquipo({})
  equipos.push(e)
  return e
}
afterEach(async () => {
  await Promise.all(equipos.splice(0).map((e) => e.limpiar()))
})

const video: FondoMedio = {
  id: 'b'.repeat(64),
  tipo: 'video',
  ajuste: 'llenar',
  x: 0.5,
  y: 0.5,
  zoom: 1,
  oscurecer: 0.4,
  fps: 30,
  duracion_ms: 2000
}
const carpeta = (e: Equipo): string => dirFondos({ dirBiblioteca: e.biblio })

async function conVideo(): Promise<Equipo> {
  const e = await nuevo()
  await sembrarCancion(e.biblio, ID_A, { titulo: 'Con fondo' })
  const ruta = join(e.biblio, ID_A, 'cancion.json')
  const c = JSON.parse(await readFile(ruta, 'utf8')) as { estilo: object }
  c.estilo = { ...c.estilo, fondo_medio: video }
  await writeFile(ruta, JSON.stringify(c))
  await mkdir(carpeta(e), { recursive: true })
  await writeFile(join(carpeta(e), `${video.id}.webm`), 'un video')
  await e.biblioteca.escanear()
  return e
}
async function llevar(conAudio: boolean): Promise<Equipo> {
  const { ruta } = await exportarA(await conVideo(), { tipo: 'canciones', ids: [ID_A], conAudio })
  const destino = await nuevo()
  destino.elegirAbrir.ruta = ruta
  const origen = (await destino.copias.elegirOrigen())!
  await importarEsperando(destino, {
    origenId: origen.origenId,
    conflictos: 'omitir',
    ajustes: false
  })
  return destino
}

describe('fondos en paquetes (ADR 0036 §8)', () => {
  it('un paquete completo lleva el video y la canción lo encuentra en el otro equipo', async () => {
    const d = await llevar(true)
    expect((await leerCancionDeDisco(d.biblio, ID_A)).estilo.fondo_medio).toEqual(video)
    expect(await readFile(join(carpeta(d), `${video.id}.webm`), 'utf8')).toBe('un video')
    expect(JSON.parse(await readFile(join(carpeta(d), `${video.id}.json`), 'utf8'))).toEqual({
      id: video.id,
      tipo: 'video',
      fps: 30,
      duracion_ms: 2000
    })
  })

  it('sin audio no lleva el video, y la canción entra igual', async () => {
    const d = await llevar(false)
    expect((await leerCancionDeDisco(d.biblio, ID_A)).estilo.fondo_medio).toEqual(video)
    expect(await readdir(carpeta(d)).catch(() => [])).toEqual([])
  })

  it('la portada propia viaja con sus dos imágenes, también sin audio, y la limpieza las respeta (ADR 0040)', async () => {
    const e = await nuevo()
    await sembrarCancion(e.biblio, ID_A, { titulo: 'Con portada' })
    const jpeg = (n: number) => new Uint8Array([0xff, 0xd8, 0xff, n])
    const ajuste = { formato: 'cuadrada', x: 0.2, y: 0.5, zoom: 1.5, fondo: '#102030' } as const
    const portada = await guardarPortada(carpeta(e), {
      imagen: jpeg(1),
      original: jpeg(2),
      ajuste
    })
    await e.biblioteca.escanear()
    await e.biblioteca.actualizar(ID_A, { portada })
    const usados = fondosEnUso(e.biblioteca, { temas: [] } as never)
    expect(usados).toEqual(new Set([portada.imagen, portada.original]))

    const { ruta } = await exportarA(e, { tipo: 'canciones', ids: [ID_A], conAudio: false })
    const d = await nuevo()
    d.elegirAbrir.ruta = ruta
    const { origenId } = (await d.copias.elegirOrigen())!
    await importarEsperando(d, { origenId, conflictos: 'omitir', ajustes: false })
    expect((await leerCancionDeDisco(d.biblio, ID_A)).portada).toEqual({ ...portada, ...ajuste })
    expect([...(await readFile(join(carpeta(d), `${portada.original}.jpg`)))]).toEqual([...jpeg(2)])
  })

  it('el manifiesto solo admite fondos por su hash', () => {
    const base = {
      formato: 'shinobi',
      version_formato: 1,
      tipo: 'cancion',
      creado: '2026-12-26T00:00:00.000Z',
      app: 'x',
      con_audio: true,
      canciones: [],
      temas: []
    }
    const con = (ruta: string) => ({
      ...base,
      fondos: [{ ruta, bytes: 1, sha256: 'a'.repeat(64) }]
    })
    expect(validarManifiesto(base).fondos).toEqual([])
    expect(validarManifiesto(con(`fondos/${video.id}.jpg`)).fondos).toHaveLength(1)
    for (const mala of ['fondos/../x.jpg', 'fondos/x.webm', `biblioteca/${video.id}.jpg`])
      expect(() => validarManifiesto(con(mala))).toThrow()
  })
})
