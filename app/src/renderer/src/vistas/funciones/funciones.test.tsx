import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { ApiShinobi, EstadoFuncionesIpc } from '@shared/ipc'
import { ContenedorToasts } from '../../componentes/Toasts'
import { cerrarTodosLosToasts } from '../../componentes/gestorToasts'
import { estadoFunciones } from './fixtures'
import { FuncionesAjustes } from './FuncionesAjustes'
import { alternar, pesoDe, ramGb, resumir, tamano } from './modelo'

describe('modelo', () => {
  it('tamaños y memoria nominal', () => {
    expect(tamano(913e6)).toBe('913 MB')
    expect(tamano(999.9e6)).toBe('1,0 GB')
    expect(tamano(1.26e9)).toBe('1,3 GB')
    expect(ramGb({ ramBytes: 34.2e9 })).toBe(32)
  })
  it('marcar arrastra la separación y desmarcarla quita lo que dependía', () => {
    expect(alternar([], 'transcribir')).toEqual(['separar', 'transcribir'])
    expect(alternar(['separar', 'transcribir'], 'separar')).toEqual([])
  })
  it('los componentes de IA solo pesan una vez y no se cuentan si ya están', () => {
    expect(pesoDe(estadoFunciones(), ['sincronizar']).total).toBe(240e6 + 913e6 + 1.26e9)
    const con = estadoFunciones({ instaladas: ['separar'], bytesIa: 0 })
    expect(pesoDe(con, ['sincronizar']).total).toBe(1.26e9)
  })
  it('sin elegir nada solo cuenta el motor básico', () => {
    expect(resumir(estadoFunciones(), [])).toEqual({
      modelos: 0,
      ia: 0,
      total: 150e6,
      espacio: 1e9,
      falta: 0,
      riesgo: false
    })
  })
  it('el espacio suma los modelos que no incluye el de IA', () => {
    const r = resumir(estadoFunciones({ espacioLibre: 5e9 }), ['separar', 'sincronizar'])
    expect(r.espacio).toBe(4e9 + 1.26e9)
    expect(r.falta).toBeCloseTo(0.26e9)
  })
})

describe('Ajustes → Funciones y modelos', () => {
  let cambiar: (e: EstadoFuncionesIpc) => void
  const api = { instalar: vi.fn(), cancelar: vi.fn(), quitar: vi.fn() }
  async function montar(e: EstadoFuncionesIpc) {
    for (const f of Object.values(api)) f.mockReset().mockResolvedValue(undefined)
    window.shinobi = {
      funciones: {
        ...api,
        estado: () => Promise.resolve(e),
        alCambiar: (cb: typeof cambiar) => {
          cambiar = cb
          return () => undefined
        }
      },
      config: { obtener: () => new Promise(() => undefined) },
      alCambiarConfig: () => () => undefined,
      runtime: {
        estado: () => new Promise(() => undefined),
        alCambiar: () => () => undefined,
        alProgreso: () => () => undefined
      }
    } as unknown as ApiShinobi
    render(
      <>
        <FuncionesAjustes />
        <ContenedorToasts />
      </>
    )
    await act(async () => {})
  }
  const fila = (name: string) => within(screen.getByRole('group', { name }))
  afterEach(() => cerrarTodosLosToasts())

  it('descarga con el tamaño total, enseña el avance, cancela y avisa al terminar', async () => {
    await montar(estadoFunciones())
    const f = fila('Separar la voz del instrumental')
    fireEvent.click(f.getByRole('button', { name: 'Descargar · 1,2 GB' }))
    expect(api.instalar).toHaveBeenCalledWith(['separar'])
    act(() =>
      cambiar(
        estadoFunciones({
          pendientes: ['separar'],
          actual: { pieza: 'ia', bytes: 120e6, total: 240e6 }
        })
      )
    )
    expect(f.getByText('Componentes de IA: 120 MB de 240 MB')).toBeInTheDocument()
    fireEvent.click(f.getByRole('button', { name: 'Cancelar' }))
    expect(api.cancelar).toHaveBeenCalled()
    await act(async () => cambiar(estadoFunciones({ instaladas: ['separar'], bytesIa: 0 })))
    expect(screen.getByText('«Separar la voz del instrumental» ya está listo.')).toBeInTheDocument()
  })

  it('quitar pide confirmación, avisa de lo que depende y explica si está en uso', async () => {
    await montar(estadoFunciones({ instaladas: ['separar', 'sincronizar'], bytesIa: 0 }))
    fireEvent.click(
      fila('Separar la voz del instrumental').getByRole('button', { name: 'Quitar…' })
    )
    const d = within(screen.getByRole('dialog'))
    expect(d.getByText(/Se liberan 913 MB/)).toBeInTheDocument()
    expect(d.getByText(/no podrás usar «Sincronizar la letra con la voz»/)).toBeInTheDocument()
    expect(api.quitar).not.toHaveBeenCalled()
    api.quitar.mockRejectedValueOnce({ codigo: 'EN_CURSO' })
    fireEvent.click(d.getByRole('button', { name: 'Quitar' }))
    await act(async () => {})
    expect(api.quitar).toHaveBeenCalledWith('separar')
    expect(screen.getByText(/se está usando ahora/)).toBeInTheDocument()
  })

  it('un error no quita lo que había y se puede reintentar', async () => {
    await montar(
      estadoFunciones({ error: { pieza: 'transcribir', codigo: 'SIN_CONEXION', mensaje: '' } })
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Lo que ya tenías sigue funcionando.')
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(api.instalar).toHaveBeenCalledWith(['transcribir'])
  })
})
