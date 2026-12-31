import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NOVEDADES } from '@shared/novedades'
import { NavegacionContexto } from '../../navegacion/estado'
import { estadoFunciones } from '../funciones/fixtures'
import { BloqueNovedades, NovedadesAlAbrir } from './Novedades'

function montar(hijo: React.ReactNode, vista: string | null = null, pruebas = false) {
  const api = {
    config: {
      obtener: vi.fn(() => Promise.resolve({ novedades: { vista } })),
      actualizar: vi.fn(() => Promise.resolve())
    },
    sistema: {
      info: () => Promise.resolve(pruebas ? { pruebas } : {}),
      abrirEnlace: vi.fn(() => Promise.resolve())
    },
    funciones: {
      estado: () => Promise.resolve(estadoFunciones({ instaladas: ['separar'] })),
      instalar: vi.fn(() => Promise.resolve()),
      alCambiar: () => () => undefined
    }
  }
  window.shinobi = api as never
  const ir = vi.fn()
  render(
    <NavegacionContexto.Provider value={{ vista: { tipo: 'biblioteca' }, ir } as never}>
      {hijo}
    </NavegacionContexto.Provider>
  )
  return { api, ir }
}
afterEach(() => {
  NOVEDADES.version = null
})

describe('Novedades', () => {
  it('se abre una vez en una versión nueva y queda anotada como vista', async () => {
    NOVEDADES.version = '9.9.9'
    const { api } = montar(<NovedadesAlAbrir instalada />, '9.9.8')
    expect(await screen.findByText('Novedades de la versión 9.9.9')).toBeInTheDocument()
    expect(api.config.actualizar).toHaveBeenCalledWith({ novedades: { vista: '9.9.9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ver todos los cambios' }))
    expect(api.sistema.abrirEnlace).toHaveBeenCalledWith(
      expect.stringMatching(/\/releases\/tag\/v9\.9\.9$/)
    )
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('una instalación nueva la da por vista sin enseñarla', async () => {
    NOVEDADES.version = '9.9.9'
    const { api } = montar(<NovedadesAlAbrir instalada={false} />)
    await waitFor(() => expect(api.config.actualizar).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('desde Ajustes se vuelve a ver y descarga una función concreta', async () => {
    const { api, ir } = montar(<BloqueNovedades />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver las novedades' }))
    fireEvent.click(
      await screen.findByRole('button', { name: /Descargar.*Sincronizar la letra con la voz/ })
    )
    expect(api.funciones.instalar).toHaveBeenCalledWith(['sincronizar'])
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Funciones y modelos' }))
    expect(ir).toHaveBeenCalledWith({ tipo: 'ajustes' })
  })
})
