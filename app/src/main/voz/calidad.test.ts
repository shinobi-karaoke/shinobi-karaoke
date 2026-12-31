import { describe, expect, it, vi } from 'vitest'
import type { Cancion } from '../../shared'
import { calidadVigente } from '../../shared/calidad'
import { sinLetra } from '../../shared/__fixtures__'
import { ServicioCalidad } from './calidad'

function montar(o: { transcribir?: boolean; tarjeta?: boolean } = {}) {
  const cancion: Cancion = sinLetra()
  const palabras = ['canta', 'la', 'luna'].map((texto, i) => ({
    texto,
    inicio_ms: 1000 + i * 500,
    fin_ms: 1400 + i * 500
  }))
  cancion.letra = {
    origen: 'manual',
    lrclib_id: null,
    offset_ms: 0,
    lineas: [
      {
        id: 'a',
        tipo: 'linea',
        texto: 'canta la luna',
        inicio_ms: 1000,
        fin_ms: 2400,
        palabras,
        origen_palabras: 'auto'
      }
    ]
  }
  const resultado = {
    lineas: [
      {
        id: 'a',
        inicio_ms: 1000,
        fin_ms: 2400,
        confianza: 0.8,
        palabras: palabras.map(({ inicio_ms, fin_ms }) => ({ inicio_ms, fin_ms, confianza: 0.8 }))
      }
    ],
    sin_letra: [{ desde_ms: 5000, hasta_ms: 7000 }],
    silencios: []
  }
  const voz = {
    disponible: (t: string) => t === 'sincronizar' || (o.transcribir ?? true),
    sincronizar: vi.fn(() => Promise.resolve(resultado)),
    escucharPalabras: vi.fn(() => Promise.resolve(palabras.map((p) => ({ ...p, seguridad: 0.9 }))))
  }
  const ponerVozSinLetra = vi.fn(() => Promise.resolve())
  const servicio = new ServicioCalidad({
    biblioteca: {
      obtener: () => cancion,
      actualizar: (_id, parche) => Promise.resolve(Object.assign(cancion, parche))
    },
    voz,
    ponerVozSinLetra,
    hayTarjeta: () => o.tarjeta ?? true,
    ahora: () => new Date('2026-12-31T10:00:00Z')
  })
  return { cancion, resultado, voz, servicio, ponerVozSinLetra }
}

describe('ServicioCalidad', () => {
  it('guarda la nota con la letra que juzga y caduca al cambiarla', async () => {
    const t = montar()
    expect(await t.servicio.valorar('x')).toMatchObject({ nota: 'buena', segunda_escucha: true })
    expect(calidadVigente(t.cancion.calidad, t.cancion.letra)?.nota).toBe('buena')
    t.cancion.letra!.lineas[0]!.fin_ms = 2500
    expect(calidadVigente(t.cancion.calidad, t.cancion.letra)).toBeNull()
  })

  it('sin la segunda escucha, o si falla, usa solo la sincronía; cancelar sí se propaga', async () => {
    const sin = montar({ transcribir: false })
    expect((await sin.servicio.valorar('x'))?.segunda_escucha).toBe(false)
    const t = montar()
    t.voz.escucharPalabras.mockRejectedValueOnce({ codigo: 'MEMORIA_INSUFICIENTE' })
    expect((await t.servicio.valorar('x'))?.segunda_escucha).toBe(false)
    t.voz.escucharPalabras.mockRejectedValueOnce({ codigo: 'CANCELADO' })
    await expect(t.servicio.valorar('x')).rejects.toMatchObject({ codigo: 'CANCELADO' })
  })

  it('en la preparación usa los inicios del .lrc para ver una primera palabra estirada', async () => {
    const t = montar({ transcribir: false })
    const l = t.cancion.letra!.lineas[0]!
    t.cancion.letra!.origen = 'lrclib'
    // Así venía en el `.lrc`; la sincronía la adelanta 4 s estirando «canta».
    const palabras = l.palabras!
    l.palabras = null
    delete l.origen_palabras
    l.inicio_ms = 5000
    l.fin_ms = null
    t.servicio.recordar('x', t.resultado)
    l.palabras = [
      { ...palabras[0]!, fin_ms: 5400 },
      ...palabras
        .slice(1)
        .map((p) => ({ ...p, inicio_ms: p.inicio_ms + 4000, fin_ms: p.fin_ms + 4000 }))
    ]
    l.origen_palabras = 'auto'
    l.inicio_ms = 1000
    l.fin_ms = 6400
    await t.servicio.trasSincronizar('x')
    expect(t.cancion.calidad?.tramos).toEqual([
      { desde_ms: 1000, hasta_ms: 6400, motivo: 'inicio' }
    ])
  })

  it('en la preparación reutiliza la sincronía, no escucha dos veces sin tarjeta y nunca falla', async () => {
    const t = montar({ tarjeta: false })
    await t.servicio.trasSincronizar('x')
    expect(t.cancion.calidad).toBeUndefined()
    t.servicio.recordar('x', t.resultado)
    await t.servicio.trasSincronizar('x')
    expect(t.voz.sincronizar).not.toHaveBeenCalled()
    expect(t.voz.escucharPalabras).not.toHaveBeenCalled()
    expect(t.ponerVozSinLetra).toHaveBeenCalledWith('x', t.resultado.sin_letra)
    expect(t.cancion.calidad?.nota).toBe('buena')
    t.servicio.recordar('x', t.resultado)
    t.ponerVozSinLetra.mockRejectedValueOnce(new Error('disco'))
    await expect(t.servicio.trasSincronizar('x')).resolves.toBeUndefined()
  })
})
