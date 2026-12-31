import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { esLrc, lrcALetra } from '@shared/letras'
import { estadoFunciones } from '../funciones/fixtures'
import { comoLrc, EscribirDesdeVoz } from './EscribirDesdeVoz'

const lineas = [
  { texto: 'Frase inventada', inicio_ms: 61_230, fin_ms: 63_000, dudosa: false },
  { texto: 'Otra más', inicio_ms: 65_000, fin_ms: 66_000, dudosa: true }
]
function montar(instaladas: ('separar' | 'transcribir')[], transcribir = vi.fn()) {
  window.shinobi = {
    voz: {
      transcribir,
      cancelar: vi.fn(() => Promise.resolve()),
      alProgreso: () => () => undefined
    },
    funciones: {
      estado: () => Promise.resolve(estadoFunciones({ instaladas })),
      instalar: vi.fn(() => Promise.resolve()),
      alCambiar: () => () => undefined
    }
  } as never
  const alEscribir = vi.fn()
  render(<EscribirDesdeVoz cancionId="c" alEscribir={alEscribir} />)
  return { alEscribir, transcribir }
}

describe('EscribirDesdeVoz', () => {
  it('entrega el borrador con sus tiempos para corregirlo', async () => {
    const t = montar(
      ['separar', 'transcribir'],
      vi.fn(() => Promise.resolve({ lineas }))
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Escribirla desde la voz' }))
    await waitFor(() => expect(t.alEscribir).toHaveBeenCalled())
    const texto = t.alEscribir.mock.calls[0]![0] as string
    expect(esLrc(texto)).toBe(true)
    let n = 0
    expect(
      lrcALetra(texto, () => String(n++)).lineas.filter((l) => l.tipo === 'linea')[0]
    ).toMatchObject({ texto: 'Frase inventada', inicio_ms: 61_230 })
  })
  it('sin la función, ofrece descargarla; si no entiende nada, lo dice', async () => {
    montar(['separar'])
    expect(await screen.findByRole('button', { name: /Descargar/ })).toBeInTheDocument()
    expect(comoLrc({ lineas: [] })).toBe('')
  })
  it('un error deja el botón para volver a intentarlo', async () => {
    montar(
      ['separar', 'transcribir'],
      vi.fn(() => Promise.reject({ codigo: 'LETRA_NO_ENCONTRADA' }))
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Escribirla desde la voz' }))
    expect(await screen.findByText('No se entendió ninguna frase en la voz.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Escribirla desde la voz' })).toBeInTheDocument()
  })
})
