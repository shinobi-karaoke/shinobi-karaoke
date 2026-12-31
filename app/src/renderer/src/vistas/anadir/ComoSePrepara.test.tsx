import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { EleccionVoz } from '@shared/cancion'
import type { EstadoFuncionesIpc } from '@shared/ipc'
import { ComoSePrepara } from './ComoSePrepara'

const funciones = {
  instaladas: ['separar', 'sincronizar'],
  pendientes: [],
  actual: null,
  error: null,
  catalogo: []
} as unknown as EstadoFuncionesIpc
const inicial: EleccionVoz = {
  idioma: 'es',
  mezcla: false,
  letra: 'buscar',
  transcribir_si_falta: false,
  sincronizar: true
}

function montar(tipo: 'voz' | 'instrumental' = 'voz') {
  const alCambiar = vi.fn()
  function Prueba() {
    const [v, setV] = useState(inicial)
    return (
      <ComoSePrepara
        tipo={tipo}
        valor={v}
        alCambiar={(n) => {
          alCambiar(n)
          setV(n)
        }}
        funciones={funciones}
      />
    )
  }
  render(<Prueba />)
  return alCambiar
}

it('«Tiene coros de apoyo» viene sin marcar, se explica al marcarla y viaja en la elección', () => {
  const alCambiar = montar()
  const casilla = screen.getByRole('checkbox', { name: /^Tiene coros de apoyo/ })
  expect(casilla).not.toBeChecked()
  fireEvent.click(casilla)
  expect(alCambiar).toHaveBeenLastCalledWith({ ...inicial, coros: true })
  expect(screen.getByText(/se tratará como coro al sincronizar/)).toBeVisible()
  // Sin sincronizar no hace nada: no se ofrece.
  fireEvent.click(screen.getByRole('checkbox', { name: /^Sincronizar cada palabra/ }))
  expect(screen.queryByRole('checkbox', { name: /^Tiene coros/ })).toBeNull()
})

it('un instrumental no la enseña', () => {
  montar('instrumental')
  expect(screen.queryByRole('checkbox', { name: /^Tiene coros/ })).toBeNull()
})
