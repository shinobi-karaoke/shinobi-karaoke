import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FondoMedio } from '@shared/estilo'
import type { ApiShinobi } from '@shared/ipc'
import { SeccionFondoMedio } from './SeccionFondoMedio'
import { T_MEDIO } from './textosMedio'

const medio: FondoMedio = {
  id: 'a'.repeat(64),
  tipo: 'imagen',
  ajuste: 'llenar',
  x: 0.5,
  y: 0.5,
  zoom: 1,
  oscurecer: 0.4
}
const elegir = vi.fn()
const cancelar = vi.fn(() => Promise.resolve())
const alCambiar = vi.fn()
const montar = (m?: FondoMedio) =>
  render(<SeccionFondoMedio medio={m} claveNueva={(c) => `${c}:1`} alCambiar={alCambiar} />)

beforeEach(() => {
  vi.clearAllMocks()
  window.shinobi = {
    fondos: { elegir, cancelar, alProgreso: () => () => undefined }
  } as unknown as ApiShinobi
})

describe('«Imagen o video» (propuesta 048)', () => {
  it('añade el medio elegido, centrado y oscurecido', async () => {
    elegir.mockResolvedValue({ id: medio.id, tipo: 'imagen' })
    montar()
    fireEvent.click(screen.getByRole('button', { name: T_MEDIO.anadir }))
    expect(screen.getByRole('button', { name: T_MEDIO.cancelar })).toBeInTheDocument()
    await waitFor(() => expect(alCambiar).toHaveBeenCalledWith(medio, 'fondo_medio.elegir:1'))
  })

  it('cancelar no cambia nada y un error se explica', async () => {
    elegir.mockResolvedValueOnce(null)
    montar()
    fireEvent.click(screen.getByRole('button', { name: T_MEDIO.anadir }))
    await screen.findByRole('button', { name: T_MEDIO.anadir })
    elegir.mockRejectedValueOnce({ codigo: 'FORMATO_NO_SOPORTADO' })
    fireEvent.click(await screen.findByRole('button', { name: T_MEDIO.anadir }))
    expect(await screen.findByRole('alert')).toHaveTextContent(T_MEDIO.error.formato)
    expect(alCambiar).not.toHaveBeenCalled()
  })

  it('con un medio, el teclado ajusta el encuadre y se puede quitar', () => {
    montar(medio)
    fireEvent.keyDown(screen.getByRole('slider', { name: T_MEDIO.oscurecer }), {
      key: 'ArrowRight'
    })
    expect(alCambiar).toHaveBeenLastCalledWith(
      { ...medio, oscurecer: 0.44 },
      'fondo_medio.oscurecer'
    )
    fireEvent.click(screen.getByRole('radio', { name: T_MEDIO.ajustar }))
    expect(alCambiar).toHaveBeenLastCalledWith(
      { ...medio, ajuste: 'ajustar' },
      'fondo_medio.ajuste'
    )
    fireEvent.click(screen.getByRole('button', { name: T_MEDIO.quitar }))
    expect(alCambiar).toHaveBeenLastCalledWith(undefined, 'fondo_medio.quitar:1')
  })
})
