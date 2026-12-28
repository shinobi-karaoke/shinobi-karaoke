import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { MarcaDeAgua } from './MarcaDeAgua'
import estilos from './exportacion.module.css'

it('muestra el logo mínimo, sin texto ni animación inline', () => {
  const { container } = render(<MarcaDeAgua />)
  const marca = container.firstElementChild as HTMLElement
  expect(marca.querySelectorAll('svg')).toHaveLength(1)
  expect(marca).toHaveTextContent(/^$/)
  expect(marca).toHaveClass(estilos.marca!)
  expect(marca.style.animation).toBe('')
})
