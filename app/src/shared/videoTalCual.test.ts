import { describe, expect, it } from 'vitest'
import { esVideoTalCual, type Cancion } from './cancion'
import { aplicaPreparar, motivosParaNoEstarLista } from './derivados'
import { ESTILO_PREDETERMINADO } from './estilo'

const hecho = { estado: 'completado', actualizado: null, error: null } as const
const cancion = (fuente: object, conVideo = true): Cancion =>
  ({
    estado: 'borrador',
    metadatos: { duracion_ms: 60_000 },
    fuente: { mezcla: 'fuente/mezcla.opus', ...fuente },
    pistas: null,
    letra: null,
    estilo: {
      ...ESTILO_PREDETERMINADO,
      ...(conVideo ? { fondo_medio: { tipo: 'video', id: 'a'.repeat(64) } } : {})
    },
    pasos: { fuente: hecho, separacion: hecho, letra: hecho, edicion: hecho }
  }) as unknown as Cancion

describe('karaoke que ya viene en video (ADR 0037)', () => {
  it('está lista sin letra y no busca ninguna', () => {
    const c = cancion({ instrumental: true, tal_cual: true })
    expect(esVideoTalCual(c)).toBe(true)
    expect(motivosParaNoEstarLista(c)).toEqual([])
    expect(aplicaPreparar(c).aplica).toBe(false)
  })

  it('sin la marca o sin su video es una instrumental más: le falta la letra', () => {
    for (const c of [
      cancion({ instrumental: true }),
      cancion({ instrumental: true, tal_cual: true }, false)
    ]) {
      expect(esVideoTalCual(c)).toBe(false)
      expect(motivosParaNoEstarLista(c).map((m) => m.codigo)).toEqual(['SIN_LETRA'])
    }
  })
})
