import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { letraSincronizada } from '@shared/__fixtures__'
import type { Letra } from '@shared/letra'
import { marcarInicio, useSincronizarVoz } from './useSincronizarVoz'

const letra = (): Letra => letraSincronizada()
const alineadas = (l: Letra) =>
  l.lineas
    .filter((x) => x.tipo === 'linea')
    .map((x) => ({
      id: x.id,
      inicio_ms: x.inicio_ms! + 40,
      fin_ms: x.inicio_ms! + 600,
      confianza: 0.9,
      palabras: x.texto.split(/\s+/).map(() => null)
    }))

/** Lo que responde main (ADR 0049). */
const respuesta = (l: Letra) => ({ lineas: alineadas(l), sin_letra: [], silencios: [] })
const sincronizar = vi.fn()
const cancelar = vi.fn(() => Promise.resolve())
beforeEach(() => {
  sincronizar.mockReset()
  cancelar.mockClear()
  window.shinobi = { voz: { sincronizar, cancelar, alProgreso: () => () => undefined } } as never
})
const montar = (l: Letra) => {
  const despachar = vi.fn()
  const h = renderHook(
    (p: { l: Letra }) =>
      useSincronizarVoz({
        cancionId: 'c',
        letra: p.l,
        duracionMs: 600_000,
        version: 3,
        despachar,
        anunciar: vi.fn()
      }),
    { initialProps: { l } }
  )
  return { ...h, despachar }
}

describe('useSincronizarVoz', () => {
  it('aplica todo en una sola acción, que «Deshacer» revierte de golpe', async () => {
    const l = letra()
    sincronizar.mockResolvedValue(respuesta(l))
    const { result, despachar } = montar(l)
    await act(() => result.current.pedir())
    expect(despachar).toHaveBeenCalledTimes(1)
    expect(despachar.mock.calls[0]![0]).toMatchObject({
      tipo: 'ajustar_silencios',
      versionCalculo: 3
    })
    expect(result.current.progreso).toBeNull()
  })

  it('no pone tiempos a una línea cuyo texto cambió mientras escuchaba', async () => {
    const l = letra()
    let soltar!: (v: unknown) => void
    sincronizar.mockReturnValue(new Promise((r) => (soltar = r)))
    const { result, rerender, despachar } = montar(l)
    let p!: Promise<void>
    act(() => void (p = result.current.pedir()))
    const otra = letra()
    const primera = otra.lineas.find((x) => x.tipo === 'linea')!
    primera.texto = 'texto distinto'
    rerender({ l: otra })
    await act(async () => {
      soltar(respuesta(l))
      await p
    })
    const nueva = despachar.mock.calls[0]![0].propuesta.letra as Letra
    expect(nueva.lineas.find((x) => x.id === primera.id)).toEqual(primera)
  })

  it('un error no toca la letra y salir del editor deja de escuchar', async () => {
    sincronizar.mockRejectedValueOnce({ codigo: 'MEMORIA_INSUFICIENTE' })
    const { result, despachar, unmount } = montar(letra())
    await act(() => result.current.pedir())
    expect(despachar).not.toHaveBeenCalled()
    sincronizar.mockReturnValue(new Promise(() => undefined))
    act(() => void result.current.pedir())
    unmount()
    expect(cancelar).toHaveBeenCalledWith('c')
  })
})

describe('marcarInicio', () => {
  it('mueve la letra entera, y avisa sin moverla si queda demasiado lejos', () => {
    const l = letra()
    const inicio = l.lineas.find((x) => x.inicio_ms !== null)!.inicio_ms!
    const despachar = vi.fn()
    marcarInicio(l, inicio + 1234, despachar)
    expect(despachar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'cambiar_desfase', offsetMs: 1230 })
    )
    marcarInicio(l, inicio + 40_000, despachar)
    expect(despachar).toHaveBeenCalledTimes(1)
  })

  it('en una letra sin tiempos marca la primera línea', () => {
    const l = letra()
    l.lineas = l.lineas.map((x) => ({ ...x, inicio_ms: null, fin_ms: null, palabras: null }))
    const despachar = vi.fn()
    marcarInicio(l, 7204, despachar)
    expect(despachar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'fijar_inicio', ms: 7200 })
    )
  })
})
