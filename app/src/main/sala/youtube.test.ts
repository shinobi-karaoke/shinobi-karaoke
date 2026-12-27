import { describe, expect, it, vi } from 'vitest'
import { youtubeDeSala } from './youtube'

const video = { id: 'aaaaaaaaaaa', titulo: 'T', canal: 'C', duracionMs: 1000, miniatura: null }

function montar(estados: Record<string, { estado: string; fuente?: string }>, youtubeId = 'otro') {
  const oyentes = new Set<() => void>()
  const obtener = (id: string) =>
    estados[id]
      ? { estado: estados[id].estado, pasos: { fuente: { estado: estados[id].fuente } } }
      : null
  const crearKaraoke = vi.fn(async () => ({ id: 'nueva' }))
  const buscarParaSala = vi.fn<(texto: string) => Promise<object[]>>(async () => [
    { id: 'corto', titulo: 'a', canal: 'b', duracionS: 200, miniaturaDataUrl: null },
    { id: 'largo', titulo: 'a', canal: 'b', duracionS: 3600, miniaturaDataUrl: null }
  ])
  const y = youtubeDeSala(
    {
      obtener,
      indiceDuplicados: () => [{ id: 'vieja', youtubeId }],
      suscribir: (cb: () => void) => (oyentes.add(cb), () => oyentes.delete(cb))
    } as never,
    { crearKaraoke, buscarParaSala } as never,
    () => true
  )
  return { y, crearKaraoke, buscarParaSala, oyentes, avisar: () => oyentes.forEach((o) => o()) }
}

describe('YouTube desde la sala', () => {
  it('añade «karaoke» a la búsqueda y deja fuera los videos largos', async () => {
    const { y, buscarParaSala } = montar({})
    expect((await y.buscar('el triste')).map((v) => v.id)).toEqual(['corto'])
    await y.buscar('Karaoke triste')
    expect(buscarParaSala.mock.calls).toEqual([['el triste karaoke'], ['Karaoke triste']])
  })

  it('usa la canción que ya estaba lista, sin descargarla otra vez', async () => {
    const { y, crearKaraoke } = montar({ vieja: { estado: 'lista' } }, video.id)
    expect(await y.preparar(video, 'descargar')).toBe('vieja')
    expect(crearKaraoke).not.toHaveBeenCalled()
  })

  it('espera a que esté lista, y falla si la descarga falla', async () => {
    const estados = { nueva: { estado: 'borrador', fuente: 'pendiente' } }
    const { y, avisar, oyentes, crearKaraoke } = montar(estados)
    const lista = y.preparar(video, 'descargar')
    await vi.waitFor(() => expect(oyentes.size).toBe(1))
    avisar()
    estados.nueva.estado = 'lista'
    avisar()
    expect(await lista).toBe('nueva')
    expect(crearKaraoke).toHaveBeenCalledWith(video, false)
    expect(oyentes.size).toBe(0)
    estados.nueva = { estado: 'borrador', fuente: 'error' }
    await expect(y.preparar(video, 'descargar')).rejects.toThrow()
  })

  it('para solo reproducir no espera ninguna descarga', async () => {
    const { y, crearKaraoke } = montar({ nueva: { estado: 'lista', fuente: 'completado' } })
    expect(await y.preparar(video, 'reproducir')).toBe('nueva')
    expect(crearKaraoke).toHaveBeenCalledWith(video, true)
  })
})
