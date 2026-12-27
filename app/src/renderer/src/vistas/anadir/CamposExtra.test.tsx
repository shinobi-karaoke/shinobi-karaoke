import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import type { DatosExtra } from '@shared/datosExtra'
import { CamposExtra } from './CamposExtra'

const biblioteca = {
  artistas: [{ valor: 'Sol Inventado', clave: 'sol inventado', canciones: 2 }],
  albumes: [],
  generos: [{ valor: 'Pop', clave: 'pop', canciones: 3 }],
  etiquetas: []
}

function montar(artistaInicial = 'Luna') {
  const visto: { extra: DatosExtra; artista: string } = { extra: {}, artista: artistaInicial }
  function Prueba() {
    const [extra, setExtra] = useState<DatosExtra>({})
    const [artista, setArtista] = useState(artistaInicial)
    Object.assign(visto, { extra, artista })
    return (
      <CamposExtra
        artista={artista}
        extra={extra}
        biblioteca={biblioteca}
        alCambiar={(e, a) => {
          setExtra(e)
          if (a !== undefined) setArtista(a)
        }}
      />
    )
  }
  render(<Prueba />)
  return visto
}
const campo = (nombre: string) => screen.getByLabelText(nombre)
const escribir = (c: HTMLElement, value: string) => fireEvent.change(c, { target: { value } })

describe('datos opcionales de la canción', () => {
  it('Intro, coma y salir del campo añaden; ✕ y Retroceso quitan', () => {
    const v = montar()
    const c = campo('Etiquetas (opcional)')
    escribir(c, 'fiesta')
    fireEvent.keyDown(c, { key: 'Enter' })
    escribir(c, 'para dúo,')
    escribir(c, 'Fiesta')
    fireEvent.blur(c)
    expect(v.extra.etiquetas).toEqual(['fiesta', 'para dúo'])
    fireEvent.click(screen.getByRole('button', { name: 'Quitar «fiesta»' }))
    expect(v.extra.etiquetas).toEqual(['para dúo'])
    fireEvent.keyDown(c, { key: 'Backspace' })
    expect(v.extra.etiquetas).toEqual([])
  })

  it('sugiere los artistas de la biblioteca y dice cómo se verá', () => {
    const v = montar()
    const c = campo('Artistas invitados (opcional)')
    escribir(c, 'sol')
    fireEvent.click(screen.getByRole('option', { name: /Sol Inventado/ }))
    expect(v.extra.invitados).toEqual(['Sol Inventado'])
    expect(screen.getByText('Se verá como «Luna ft. Sol Inventado».')).toBeInTheDocument()
  })

  it('«ft.» se separa con un clic, no solo', () => {
    const v = montar('Luna ft. Mar')
    expect(v.artista).toBe('Luna ft. Mar')
    fireEvent.click(screen.getByRole('button', { name: 'Separar invitados' }))
    expect(v).toEqual({ artista: 'Luna', extra: { invitados: ['Mar'] } })
  })

  it('un año a medias no se guarda y vuelve al último válido', () => {
    const v = montar()
    const c = campo('Año (opcional)')
    escribir(c, '1999')
    escribir(c, '19')
    fireEvent.blur(c)
    expect(v.extra.anio).toBe(1999)
    expect(c).toHaveValue('1999')
    escribir(c, '')
    expect(v.extra.anio).toBeNull()
  })
})
