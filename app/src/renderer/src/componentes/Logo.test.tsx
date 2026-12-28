import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Logo, LogoMinimo } from './Logo'

it('se anuncia con el nombre de la app y da nombre al botón que lo contiene', () => {
  render(
    <button>
      <Logo />
    </button>
  )
  expect(screen.getByRole('button', { name: 'Shinobi Karaoke' })).toBeInTheDocument()
})

it('decorativo y mínimo no se anuncian', () => {
  const { container } = render(
    <>
      <Logo decorativo />
      <LogoMinimo />
    </>
  )
  expect(screen.queryByRole('img')).toBeNull()
  expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2)
})
