import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { estadoP1 } from '@shared/__fixtures__/sesion'
import type { SalidaEditor } from '@shared/salidaAudio'
import { NavegacionContexto } from '../../navegacion/estado'
import { SalidaAudioContexto } from '../../salidaAudio/contexto'
import { SAL } from '../../salidaAudio/textos'
import { SesionContexto, sesionVacia } from '../../sesion/ProveedorSesion'
import { EDI_SONANDO } from '../../sesion/textos'
import { apiEditorFalsa, cancionSeparando, cancionSincronizadaLrclib } from './fixturesApi'
import { Editor } from './Editor'

const visto = vi.hoisted(() => ({ salida: undefined as unknown }))
vi.mock('../../karaoke/useMotorAudio', () => ({
  useMotorAudio: (o: { salida: unknown }) => {
    visto.salida = o.salida
    return {
      motor: null,
      estado: { sonando: false, pista: 'original', velocidad: 1, duracionMs: 30_000 }
    }
  }
}))

const SILENCIO: SalidaEditor = { tipo: 'silencio', id: null, etiqueta: null }

function montar(cancion: ReturnType<typeof cancionSincronizadaLrclib>, suena: boolean) {
  window.shinobi = apiEditorFalsa({ cancion }).api as unknown as typeof window.shinobi
  const estado = estadoP1()
  estado.activa!.cancionId = suena ? cancion.id : 'otra'
  render(
    <SalidaAudioContexto.Provider
      value={{
        lista: { dispositivos: [], predeterminada: null },
        karaoke: null,
        editor: SILENCIO,
        fijarKaraoke: () => Promise.resolve(true),
        fijarEditor: () => Promise.resolve(true)
      }}
    >
      <SesionContexto.Provider value={{ ...sesionVacia, estado, haySesion: true }}>
        <NavegacionContexto.Provider
          value={{ vista: { tipo: 'cancion', id: cancion.id, paso: 'editor' }, ir: vi.fn() }}
        >
          <Editor id={cancion.id} />
        </NavegacionContexto.Provider>
      </SesionContexto.Provider>
    </SalidaAudioContexto.Provider>
  )
}

beforeEach(() => {
  visto.salida = undefined
})

it('en silencio y sin onda de la voz avisa y deja editar; con la otra pantalla no se prueba', async () => {
  montar(cancionSeparando(), false)
  expect(await screen.findByText(SAL.sinOnda)).toBeInTheDocument()
  expect(visto.salida).toBeNull()
  expect(screen.getByRole('button', { name: 'Sincronizar al ritmo' })).toBeEnabled()
  expect(screen.getByRole('button', { name: /^Probar a pantalla completa/ })).toHaveAttribute(
    'aria-disabled',
    'true'
  )
  expect(screen.queryByText(EDI_SONANDO.aviso)).toBeNull()
})

it('si la canción abierta empieza a sonar en la otra pantalla, lo cuenta y sigue abierta', async () => {
  montar(cancionSincronizadaLrclib(), true)
  expect(await screen.findByText(EDI_SONANDO.aviso)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Sincronizar al ritmo' })).toBeEnabled()
})
