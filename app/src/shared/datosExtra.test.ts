import { describe, expect, it } from 'vitest'
import { metadatosSchema } from './cancion'
import { anadirALista, artistaConInvitados, repartirInvitados } from './datosExtra'

describe('datos opcionales de una canción (ADR 0039)', () => {
  it('reparte «ft.» y no confunde nombres que lo contienen', () => {
    expect(repartirInvitados('Luna Inventada ft. Sol & Mar, Río')).toEqual({
      artista: 'Luna Inventada',
      invitados: ['Sol', 'Mar', 'Río']
    })
    expect(repartirInvitados('Luna (feat. Sol y Sombra)')).toEqual({
      artista: 'Luna',
      invitados: ['Sol y Sombra']
    })
    for (const n of ['Luna y Sol', 'Daft Luna', 'Feat', 'ft. Sol'])
      expect(repartirInvitados(n), n).toBeNull()
  })

  it('muestra los invitados y no repite por mayúsculas', () => {
    expect(artistaConInvitados('Luna', ['Sol', 'Mar', 'Río'])).toBe('Luna ft. Sol, Mar y Río')
    expect(artistaConInvitados('Luna')).toBe('Luna')
    expect(artistaConInvitados('Luna', ['luna'])).toBe('Luna')
    expect(artistaConInvitados('Luna', ['Luna', 'Sol'])).toBe('Luna ft. Sol')
    expect(anadirALista(['Fiesta'], [' fiesta ', 'Dúo', ''], 20)).toEqual(['Fiesta', 'Dúo'])
  })

  it('un dato ilegible se ignora sin dañar la canción', () => {
    const base = { titulo: 'T', artista: 'A', album: null, duracion_ms: 1000 }
    expect(
      metadatosSchema.parse({ ...base, anio: 'ayer', etiquetas: 'x', genero: 'Pop' })
    ).toMatchObject({ ...base, genero: 'Pop' })
  })
})
