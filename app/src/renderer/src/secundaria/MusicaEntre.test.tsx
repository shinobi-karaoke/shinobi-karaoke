import { act, fireEvent, render, screen } from '@testing-library/react'
import { barajar, MusicaEntre } from './MusicaEntre'

const pista = () => screen.getByTestId('musica-entre').getAttribute('src')
let play: ReturnType<typeof vi.fn>
let pause: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.useFakeTimers()
  play = vi.fn(() => Promise.resolve())
  pause = vi.fn()
  HTMLMediaElement.prototype.play = play as never
  HTMLMediaElement.prototype.pause = pause as never
})
afterEach(() => vi.useRealTimers())

it('baraja sin perder ninguna', () => {
  expect(barajar(['a', 'b', 'c'], () => 0).sort()).toEqual(['a', 'b', 'c'])
})

it('suena, se funde y calla al cantar, y sigue con la misma pista después', () => {
  const musica = { canciones: ['a', 'b', 'c'], volumen: 0.5 }
  const { rerender } = render(<MusicaEntre musica={musica} volumen={0.8} />)
  const audio = screen.getByTestId<HTMLAudioElement>('musica-entre')
  expect(play).toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(1500))
  expect(audio.volume).toBeCloseTo(0.4)
  const sonaba = pista()
  rerender(<MusicaEntre musica={undefined} volumen={0.8} />)
  act(() => vi.advanceTimersByTime(1500))
  expect(audio.volume).toBe(0)
  expect(pause).toHaveBeenCalled()
  rerender(<MusicaEntre musica={{ ...musica }} volumen={0.8} />)
  expect(pista()).toBe(sonaba)
})

it('al terminar pasa a otra, y con todas rotas deja de intentarlo', () => {
  render(<MusicaEntre musica={{ canciones: ['a', 'b'], volumen: 1 }} volumen={1} />)
  const primera = pista()
  fireEvent.ended(screen.getByTestId('musica-entre'))
  expect(pista()).not.toBe(primera)
  fireEvent.error(screen.getByTestId('musica-entre'))
  expect(pista()).toBe(primera)
  fireEvent.error(screen.getByTestId('musica-entre'))
  expect(pista()).toBe(primera)
})
