import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { configPredeterminada, type Config } from '@shared/config'
import type { ConfigParcialRenderer } from '@shared/ipc'
import { estadoP1 } from '@shared/__fixtures__/sesion'
import { ContenedorToasts } from '../componentes/Toasts'
import { ProveedorSesion } from '../sesion/ProveedorSesion'
import { instalarApiSesion } from '../sesion/pruebas'
import { EDI_BLOQUEO, EDI_SONANDO } from '../sesion/textos'
import { useAccionBloqueable } from '../sesion/useAccionBloqueable'
import { ProveedorSalidaAudio } from './ProveedorSalidaAudio'
import { SelectorSalidaEditor, SelectorSalidaKaraoke } from './SelectorSalida'
import { SAL } from './textos'

const salida = (deviceId: string, label: string, groupId = deviceId) => ({
  kind: 'audiooutput',
  deviceId,
  label,
  groupId
})
const TODAS = [
  salida('default', 'Default - Altavoces', 'a'),
  salida('a', 'Altavoces'),
  salida('h', 'HDMI'),
  salida('c', 'Cascos (1234:abcd)')
]
let conectadas = TODAS
let medios: EventTarget
let config: Config

const cambiar = async (lista: typeof TODAS) => {
  conectadas = lista
  await act(async () => {
    medios.dispatchEvent(new Event('devicechange'))
  })
}

function montar(hijos: React.ReactNode, conSesion = false) {
  const oyentes = new Set<(c: Config) => void>()
  window.shinobi = {
    alCambiarConfig: (cb: (c: Config) => void) => {
      oyentes.add(cb)
      return () => oyentes.delete(cb)
    },
    config: {
      obtener: () => Promise.resolve(config),
      actualizar: vi.fn((p: ConfigParcialRenderer) => {
        config = {
          ...config,
          reproductor: { ...config.reproductor, ...p.reproductor } as Config['reproductor'],
          editor: { ...config.editor, ...p.editor } as Config['editor']
        }
        oyentes.forEach((cb) => cb(config))
        return Promise.resolve(config)
      })
    }
  } as never
  if (conSesion) instalarApiSesion(estadoP1())
  render(
    <ProveedorSalidaAudio>
      <ProveedorSesion>{hijos}</ProveedorSesion>
      <ContenedorToasts />
    </ProveedorSalidaAudio>
  )
}

beforeEach(() => {
  conectadas = TODAS
  config = configPredeterminada()
  medios = Object.assign(new EventTarget(), {
    enumerateDevices: () => Promise.resolve(conectadas)
  })
  Object.defineProperty(navigator, 'mediaDevices', { value: medios, configurable: true })
})
afterEach(() => {
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

describe('selectores', () => {
  it('el del karaoke guarda id y nombre, avisa si se desconecta y lo retoma', async () => {
    montar(<SelectorSalidaKaraoke />)
    const lista = screen.getByLabelText(SAL.karaoke)
    await screen.findByRole('option', { name: SAL.predeterminada('Altavoces') })
    expect(lista).toHaveValue('')
    await act(async () => void fireEvent.change(lista, { target: { value: 'd:c' } }))
    expect(config.reproductor.salida).toEqual({ id: 'c', etiqueta: 'Cascos (1234:abcd)' })
    expect(lista).toHaveValue('d:c')

    await cambiar(TODAS.slice(0, 3))
    expect(await screen.findByText(SAL.toast.karaokeFuera('Cascos'))).toBeInTheDocument()
    expect(screen.getByText(SAL.karaokeFalta)).toBeInTheDocument()
    expect(screen.getByRole('option', { name: SAL.sinConectar('Cascos') })).toBeInTheDocument()
    expect(lista).toHaveValue('d:c')

    // Vuelve con otro id: se reconoce por el nombre.
    await cambiar([...TODAS.slice(0, 3), salida('c2', 'Cascos (1234:abcd)')])
    expect(await screen.findByText(SAL.toast.karaokeVuelve('Cascos'))).toBeInTheDocument()
    expect(lista).toHaveValue('d:c2')
  })

  it('el del editor explica por qué está en silencio durante la sesión', async () => {
    config.editor.salida = { tipo: 'dispositivo', id: 'a', etiqueta: 'Altavoces' }
    montar(<SelectorSalidaEditor haySesion sinMisma />)
    expect(await screen.findByText(SAL.motivo.coincide)).toBeInTheDocument()
    expect(screen.getByRole('option', { name: SAL.misma })).toBeDisabled()
  })
})

describe('bloqueo durante la sesión', () => {
  function Editar({ id, alEditar }: { id: string; alEditar: () => void }) {
    const b = useAccionBloqueable(id)
    return (
      <button {...b.atributos(`Editar ${id}`)} onClick={() => b.intentar(alEditar)}>
        Editar {id}
      </button>
    )
  }

  it('desde el aviso se elige otra salida y se hace lo pulsado; la que suena sigue cerrada', async () => {
    const suena = estadoP1().activa!.cancionId
    const editar = vi.fn()
    montar(
      <>
        <Editar id="otra" alEditar={editar} />
        <Editar id={suena} alEditar={editar} />
      </>,
      true
    )
    const otra = await screen.findByRole('button', { name: `Editar otra${EDI_BLOQUEO.aria}` })
    fireEvent.click(otra)
    expect(await screen.findByRole('dialog', { name: EDI_BLOQUEO.titulo })).toBeInTheDocument()
    // La predeterminada es la del karaoke: sus altavoces no se ofrecen.
    expect(screen.queryByRole('option', { name: 'Altavoces' })).toBeNull()
    expect(screen.getByRole('button', { name: EDI_BLOQUEO.editar })).toBeDisabled()
    fireEvent.change(screen.getByLabelText(SAL.editor), { target: { value: 'silencio' } })
    fireEvent.click(screen.getByRole('button', { name: EDI_BLOQUEO.editar }))
    await waitFor(() => expect(editar).toHaveBeenCalledOnce())
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: `Editar ${suena}${EDI_SONANDO.aria}` }))
    expect(await screen.findByRole('dialog', { name: EDI_SONANDO.titulo })).toBeInTheDocument()
    expect(editar).toHaveBeenCalledOnce()
  })
})
