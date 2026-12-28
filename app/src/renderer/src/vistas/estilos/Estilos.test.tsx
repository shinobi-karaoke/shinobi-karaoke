import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ESTILO_PREDETERMINADO } from '@shared/estilo'
import type { ApiShinobi, CatalogoIpc } from '@shared/ipc'
import { letraSchema } from '@shared/letra'
import { cerrarTodosLosToasts } from '../../componentes/gestorToasts'
import { NavegacionContexto, type Vista } from '../../navegacion/estado'
import {
  catalogoPrueba,
  temaCatalogoPrueba,
  temasFalsos,
  type TemasFalsos
} from '../biblioteca/temasFalsos'
import { Estilos } from './Estilos'
import { letraEjemplo } from './letraEjemplo'
import { EST } from './textos'

vi.mock('../../karaoke/PantallaLetra', () => ({
  PantallaLetra: ({ letra }: { letra: { partes?: unknown } }) => (
    <div data-testid="previa" data-reparto={String(Boolean(letra.partes))} />
  )
}))

const NEON = '11111111-1111-4111-8111-111111111111'
const PAPEL = '33333333-3333-4333-8333-333333333333'

let t: TemasFalsos
let guarda: ((destino: Vista) => Promise<boolean> | boolean) | null
const ir = vi.fn()

function montar(cambios: Partial<CatalogoIpc> = {}, temaId?: string) {
  t = temasFalsos(
    catalogoPrueba({
      temas: [
        temaCatalogoPrueba({ id: PAPEL, nombre: 'Papel' }),
        temaCatalogoPrueba({ id: NEON, nombre: 'Neón' })
      ],
      ...cambios
    })
  )
  window.shinobi = {
    temas: t.api.temas,
    alCambiarTemas: t.api.alCambiarTemas
  } as unknown as ApiShinobi
  return render(
    <NavegacionContexto.Provider
      value={{
        vista: { tipo: 'estilos' },
        ir,
        registrarGuardaSalida: (fn) => {
          guarda = fn as typeof guarda
          return () => undefined
        }
      }}
    >
      <Estilos temaId={temaId} />
    </NavegacionContexto.Provider>
  )
}

const llamadas = (metodo: string) => t.llamadas.filter((l) => l.metodo === metodo)
const abierto = (nombre: string) => screen.findByRole('heading', { level: 2, name: nombre })
const boton = (name: string | RegExp) => screen.getByRole('button', { name })
/** Cambia el tamaño de la letra: un control cualquiera del panel. */
function cambiarAlgo() {
  fireEvent.keyDown(screen.getAllByRole('slider')[0]!, { key: 'ArrowRight' })
}

beforeEach(() => {
  vi.clearAllMocks()
  guarda = null
})
afterEach(() => cerrarTodosLosToasts())

describe('letra de ejemplo', () => {
  it('es una letra válida con y sin reparto', () => {
    expect(letraSchema.safeParse(letraEjemplo('uno')).success).toBe(true)
    expect(letraSchema.safeParse(letraEjemplo('duo')).success).toBe(true)
    expect(new Set(letraEjemplo('duo').lineas.map((l) => l.parte))).toEqual(
      new Set([undefined, 'c2', 'todos', 'coro'])
    )
  })
})

describe('Estilos (spec 11)', () => {
  it('abre el predeterminado, el pedido o el primero por orden alfabético', async () => {
    const { unmount } = montar({ predeterminado: PAPEL })
    await abierto('Papel')
    unmount()
    const otra = montar({ predeterminado: PAPEL }, NEON)
    await abierto('Neón')
    otra.unmount()
    montar()
    await abierto('Neón')
  })

  it('sin cambios, guardar y descartar están apagados; con cambios, guardar enseña el impacto y escribe', async () => {
    montar()
    await abierto('Neón')
    expect(boton('Guardar en el tema…')).toHaveAttribute('aria-disabled', 'true')
    cambiarAlgo()
    expect(boton('Guardar en el tema…')).not.toHaveAttribute('aria-disabled')
    fireEvent.click(boton('Guardar en el tema…'))
    const dialogo = await screen.findByRole('dialog')
    fireEvent.click(await within(dialogo).findByRole('button', { name: 'Guardar en «Neón»' }))
    await waitFor(() => expect(llamadas('temas.ejecutar')).toHaveLength(1))
    const op = llamadas('temas.ejecutar')[0]!.args[0] as { tipo: string; temaId: string }
    expect(op).toMatchObject({ tipo: 'editar', temaId: NEON })
    expect((op as unknown as { estilo: unknown }).estilo).not.toEqual(ESTILO_PREDETERMINADO)
    await waitFor(() =>
      expect(boton('Guardar en el tema…')).toHaveAttribute('aria-disabled', 'true')
    )
  })

  it('deshacer y rehacer recorren el borrador', async () => {
    montar()
    await abierto('Neón')
    expect(boton(EST.deshacer)).toBeDisabled()
    cambiarAlgo()
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(boton('Guardar en el tema…')).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(boton(EST.rehacer))
    expect(boton('Guardar en el tema…')).not.toHaveAttribute('aria-disabled')
  })

  it('con cambios, elegir otro tema pregunta antes; «Seguir editando» no cambia nada', async () => {
    montar()
    await abierto('Neón')
    cambiarAlgo()
    fireEvent.click(boton(/Papel/))
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Seguir editando' })
    )
    await abierto('Neón')
    fireEvent.click(boton(/Papel/))
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Descartar cambios del tema'
      })
    )
    await abierto('Papel')
    expect(boton('Guardar en el tema…')).toHaveAttribute('aria-disabled', 'true')
  })

  it('la guarda de salida pregunta solo con cambios', async () => {
    montar()
    await abierto('Neón')
    expect(await guarda!({ tipo: 'biblioteca' })).toBe(true)
    cambiarAlgo()
    let respuesta: boolean | Promise<boolean> = true
    act(() => {
      respuesta = guarda!({ tipo: 'biblioteca' })
    })
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Seguir editando' })
    )
    expect(await respuesta).toBe(false)
  })

  it('sin temas ofrece crear el primero con el estilo incluido', async () => {
    montar({ temas: [] })
    expect(await screen.findByText(EST.vacio)).toBeInTheDocument()
    fireEvent.click(boton(EST.nuevo))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByRole('textbox')).toHaveValue(EST.nuevoPropuesta)
    fireEvent.submit(within(dialogo).getByRole('textbox').closest('form') ?? dialogo)
    const crear = within(dialogo).queryByRole('button', { name: /Crear|Guardar/ })
    if (crear && llamadas('temas.crear').length === 0) fireEvent.click(crear)
    await waitFor(() => expect(llamadas('temas.crear')).toHaveLength(1))
    expect(llamadas('temas.crear')[0]!.args[0]).toEqual({
      nombre: EST.nuevoPropuesta,
      estilo: ESTILO_PREDETERMINADO
    })
  })

  it('«Dúo y coro» reparte la letra de ejemplo', async () => {
    montar()
    await abierto('Neón')
    expect(screen.getByTestId('previa')).toHaveAttribute('data-reparto', 'false')
    fireEvent.click(screen.getByRole('radio', { name: EST.duo }))
    expect(screen.getByTestId('previa')).toHaveAttribute('data-reparto', 'true')
  })

  it('en solo lectura se ve pero no se edita', async () => {
    montar({ soloLectura: true })
    await abierto('Neón')
    expect(screen.queryByRole('button', { name: 'Guardar en el tema…' })).toBeNull()
    expect(boton(EST.nuevo)).toHaveAttribute('aria-disabled', 'true')
  })
})
