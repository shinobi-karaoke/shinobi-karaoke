import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  crearApiExportacionFalsa,
  exportacionCompletada,
  exportacionDePrueba,
  ID_TRABAJO,
  perfilesDePrueba
} from '@shared/__fixtures__/exportacion'
import type { ExportacionIpc, GraficosIpc } from '@shared/exportacion'
import { SesionContexto, sesionVacia } from '../../sesion/ProveedorSesion'
import { ExportacionContexto } from '../contexto'
import { DialogoFormularioLote } from '../lote/DialogoFormularioLote'
import { instalarApiExportacion } from '../pruebas'
import { DialogoExportacion } from './DialogoExportacion'

/** Casilla «Usar la tarjeta gráfica» (spec 10, 2026-12-31; ADR 0050). */

afterEach(() => cleanup())

const si = { disponible: true, motivo: null, recomendado: true } as const
const no = (motivo: 'sin_codificador' | 'formato' | 'fallo' | 'no_comprobado') =>
  ({ disponible: false, motivo, recomendado: false }) as const

function montar(
  graficos: GraficosIpc | undefined,
  o: {
    config?: Record<string, unknown>
    lote?: boolean
    trabajo?: ExportacionIpc
  } = {}
) {
  const actualizar = vi.fn(async () => ({}))
  const config = o.config ?? {}
  const api = instalarApiExportacion({
    exportacion: crearApiExportacionFalsa({
      perfiles: { ...perfilesDePrueba(), ...(graficos ? { graficos } : {}) }
    }),
    config,
    extra: { config: { obtener: () => Promise.resolve({ exportacion: config }), actualizar } }
  })
  render(
    <SesionContexto.Provider value={sesionVacia}>
      <ExportacionContexto.Provider
        value={{
          exportaciones: o.trabajo ? [o.trabajo] : [],
          activaDe: () => undefined,
          abrir: () => undefined,
          lotes: [],
          abrirLote: () => undefined,
          verLote: () => undefined,
          cerrar: vi.fn(),
          iniciada: vi.fn(),
          pedirCancelar: () => undefined
        }}
      >
        {o.lote ? (
          <DialogoFormularioLote
            cancionIds={['c1', 'c2']}
            noAplican={[]}
            alIniciado={vi.fn()}
            alCerrar={vi.fn()}
          />
        ) : (
          <DialogoExportacion
            peticion={o.trabajo ? { cancionId: 'c1', trabajoId: ID_TRABAJO } : { cancionId: 'c1' }}
            alCerrar={vi.fn()}
          />
        )}
      </ExportacionContexto.Provider>
    </SesionContexto.Provider>
  )
  return { api, actualizar }
}
const casilla = () => screen.queryByRole('checkbox', { name: 'Usar la tarjeta gráfica' })
const lista = () => screen.findByRole('radiogroup', { name: 'Formato' })
const pedido = (api: { llamadas: unknown[][] }, metodo: string) =>
  api.llamadas.filter((l) => l[0] === metodo).at(-1)?.[1] as Record<string, unknown> | undefined

it('G1: disponible y recomendada, viene marcada; se envía, se recuerda y cambia la estimación', async () => {
  const { api, actualizar } = montar({ mkv_av1: si, webm_vp9: no('formato') })
  await lista()
  expect(casilla()).toBeChecked()
  expect(casilla()).toHaveAccessibleDescription(
    'El video tarda menos y el procesador trabaja menos. Si la tarjeta falla, el video se termina sin ella.'
  )
  await waitFor(() => expect(pedido(api, 'estimar')).toMatchObject({ graficos: true }))
  fireEvent.click(casilla()!)
  expect(actualizar).toHaveBeenCalledWith({ exportacion: { graficos: false } })
  await waitFor(() => expect(pedido(api, 'estimar')).not.toHaveProperty('graficos'))
  fireEvent.click(casilla()!)
  fireEvent.click(screen.getByRole('button', { name: 'Exportar' }))
  await waitFor(() => expect(pedido(api, 'iniciar')).toMatchObject({ graficos: true }))
})

it('sin medir, viene sin marcar; lo que eligió el usuario manda', async () => {
  const sinMedir = { disponible: true, motivo: null, recomendado: false } as const
  montar({ mkv_av1: sinMedir, webm_vp9: sinMedir })
  await lista()
  expect(casilla()).not.toBeChecked()
  cleanup()
  montar({ mkv_av1: sinMedir, webm_vp9: sinMedir }, { config: { graficos: true } })
  await lista()
  expect(casilla()).toBeChecked()
})

it.each([
  [
    'sin_codificador',
    'No disponible: hace falta una NVIDIA RTX 40, AMD RX 7000 o Intel Arc, o posterior, con el controlador al día.'
  ],
  [
    'fallo',
    'No disponible: la tarjeta gráfica falló con otro video. Se volverá a ofrecer al reiniciar Shinobi Karaoke.'
  ],
  ['no_comprobado', 'No disponible: no se pudo comprobar tu tarjeta gráfica.']
] as const)('G2: %s, desactivada con su motivo y sin enviarse', async (motivo, texto) => {
  const { api } = montar(
    { mkv_av1: no(motivo), webm_vp9: no(motivo) },
    { config: { graficos: true } }
  )
  await lista()
  expect(casilla()).toBeDisabled()
  expect(casilla()).not.toBeChecked()
  expect(casilla()).toHaveAccessibleDescription(texto)
  fireEvent.click(screen.getByRole('button', { name: 'Exportar' }))
  await waitFor(() => expect(pedido(api, 'iniciar')).toBeDefined())
  expect(pedido(api, 'iniciar')).not.toHaveProperty('graficos')
})

it('G3: con WebM explica el formato, con MP4 no está y en Mac tampoco', async () => {
  montar({ mkv_av1: si, webm_vp9: no('formato') })
  await lista()
  fireEvent.click(screen.getByRole('radio', { name: 'WebM (VP9 + Opus)' }))
  expect(casilla()).toBeDisabled()
  expect(casilla()).toHaveAccessibleDescription('No disponible con WebM. Con MKV sí puedes usarla.')
  fireEvent.click(screen.getByRole('radio', { name: 'MP4 (H.264 + AAC)' }))
  expect(casilla()).toBeNull()
  cleanup()
  montar(undefined)
  await lista()
  expect(casilla()).toBeNull()
})

it('el lote ofrece la misma casilla y la envía', async () => {
  const { api } = montar({ mkv_av1: si, webm_vp9: si }, { lote: true })
  await lista()
  expect(casilla()).toBeChecked()
  const boton = screen.getByRole('button', { name: /^Exportar 2/ })
  await waitFor(() => expect(boton).toBeEnabled())
  fireEvent.click(boton)
  await waitFor(() => expect(pedido(api, 'iniciarLote')).toMatchObject({ graficos: true }))
})

it('G4: el progreso avisa de que volvió a empezar y el éxito dice cómo se hizo', async () => {
  montar(undefined, { trabajo: exportacionDePrueba({ graficos: 'respaldo' }) })
  expect(
    await screen.findByText('La tarjeta gráfica falló. El video ha vuelto a empezar sin ella.')
  ).toBeInTheDocument()
  cleanup()
  montar(undefined, { trabajo: { ...exportacionCompletada(), graficos: 'respaldo' } })
  expect(
    await screen.findByText('La tarjeta gráfica falló y el video se creó sin ella.')
  ).toBeInTheDocument()
  cleanup()
  montar(undefined, { trabajo: { ...exportacionCompletada(), graficos: 'en_uso' } })
  expect(await screen.findByText('Creado con la tarjeta gráfica.')).toBeInTheDocument()
})
