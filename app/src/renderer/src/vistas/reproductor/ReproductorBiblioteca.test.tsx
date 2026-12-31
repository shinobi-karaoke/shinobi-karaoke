import { render, waitFor } from '@testing-library/react'
import { FIXTURES } from '@shared/__fixtures__'
import { configPredeterminada } from '@shared/config'
import type { Estilo } from '@shared/estilo'
import { fixtures } from '../biblioteca/fixturesApi'
import { cancionIpcPrueba } from '../biblioteca/resumenPrueba'
import { ReproductorBiblioteca } from './ReproductorBiblioteca'

const pintado = vi.hoisted(() => ({ estilo: null as unknown }))
vi.mock('./Reproductor', () => ({
  Reproductor: ({ cancion }: { cancion: { estilo: unknown } }) => {
    pintado.estilo = cancion.estilo
    return null
  }
}))

it('pinta el estilo vigente del tema, no la instantánea guardada en la canción', async () => {
  const cancion = FIXTURES.lista()
  const ipc = cancionIpcPrueba(cancion)
  const vigente: Estilo = {
    ...cancion.estilo,
    letra: { ...cancion.estilo.letra, color: '#00FF00' }
  }
  ipc.resuelta = { ...ipc.resuelta, procedencia: 'album', estilo: vigente }
  const api = fixtures({ listar: async () => [], biblioteca: { obtener: async () => ipc } })
  api.config.obtener = async () => configPredeterminada()
  window.shinobi = api
  render(<ReproductorBiblioteca id={cancion.id} alCerrar={() => {}} />)
  await waitFor(() => expect(pintado.estilo).not.toBeNull())
  expect(cancion.estilo.letra.color).not.toBe('#00FF00')
  expect(pintado.estilo).toMatchObject({ letra: { color: '#00FF00' } })
})
