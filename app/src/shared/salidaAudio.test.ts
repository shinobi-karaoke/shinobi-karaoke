import { describe, expect, it } from 'vitest'
import { configSchema } from './config'
import { configParcialRendererSchema } from './ipc'
import {
  buscarDispositivo,
  listaDeSalidas,
  mismaSalida,
  salidaEfectivaEditor,
  sumideroKaraoke
} from './salidaAudio'

const d = (deviceId: string, label: string, groupId = 'g', kind = 'audiooutput') => ({
  deviceId,
  label,
  groupId,
  kind
})
const LISTA = listaDeSalidas([
  d('default', 'Default - Altavoces (Tarjeta)', 'g1'),
  d('communications', 'Communications - Altavoces (Tarjeta)', 'g1'),
  d('a', 'Altavoces (Tarjeta)', 'g1'),
  d('h', 'HDMI (Tarjeta)', 'g1'),
  d('c', 'Cascos', 'g2'),
  d('mic', 'Micro', 'g2', 'audioinput'),
  d('', '', '')
])
const disp = (id: string, etiqueta: string) => ({ id, etiqueta })
const editor = (id: string, etiqueta: string) => ({ tipo: 'dispositivo' as const, id, etiqueta })

describe('salidas del sistema', () => {
  it('quita los alias y sabe cuál es la predeterminada aunque el grupo se comparta', () => {
    expect(LISTA.dispositivos.map((x) => x.id)).toEqual(['a', 'h', 'c'])
    expect(LISTA.predeterminada?.id).toBe('a')
    expect(listaDeSalidas([d('default', 'Default'), d('a', 'X')]).predeterminada).toBeNull()
  })

  it('recupera por nombre si el id cambió y cae en la predeterminada si no está', () => {
    expect(buscarDispositivo(disp('viejo', 'Cascos'), LISTA)?.id).toBe('c')
    expect(sumideroKaraoke(disp('viejo', 'Cascos'), LISTA)).toBe('c')
    expect(sumideroKaraoke(disp('x', 'Otro'), LISTA)).toBe('')
    expect(sumideroKaraoke(null, LISTA)).toBe('')
  })

  it('reconoce la predeterminada y el mismo dispositivo elegido a mano', () => {
    expect(mismaSalida('', 'a', LISTA)).toBe(true)
    expect(mismaSalida('', 'h', LISTA)).toBe(false)
    expect(mismaSalida(null, null, LISTA)).toBe(false)
  })
})

describe('salida del editor', () => {
  it('sin sesión: la del karaoke, la elegida o la predeterminada si falta', () => {
    const misma = { tipo: 'karaoke' as const, id: null, etiqueta: null }
    expect(salidaEfectivaEditor(misma, disp('h', 'HDMI (Tarjeta)'), LISTA, false).sumidero).toBe(
      'h'
    )
    expect(salidaEfectivaEditor(editor('c', 'Cascos'), null, LISTA, false).sumidero).toBe('c')
    expect(salidaEfectivaEditor(editor('z', 'Z'), null, LISTA, false)).toEqual({
      sumidero: '',
      motivo: 'falta'
    })
  })

  it('con sesión nunca suena por donde suena el karaoke', () => {
    expect(salidaEfectivaEditor(editor('c', 'Cascos'), null, LISTA, true).sumidero).toBe('c')
    expect(salidaEfectivaEditor(editor('a', 'Altavoces (Tarjeta)'), null, LISTA, true)).toEqual({
      sumidero: null,
      motivo: 'coincide'
    })
    expect(salidaEfectivaEditor(editor('z', 'Z'), null, LISTA, true)).toEqual({
      sumidero: null,
      motivo: 'faltaSesion'
    })
    // El karaoke perdió su dispositivo y cayó en la predeterminada, que es la del editor.
    expect(
      salidaEfectivaEditor(editor('a', 'Altavoces (Tarjeta)'), disp('z', 'Z'), LISTA, true).motivo
    ).toBe('coincide')
  })
})

describe('configuración', () => {
  it('sin los campos, o con valores raros, todo queda como siempre', () => {
    for (const c of [
      {},
      { reproductor: { salida: 3, transicion_s: 4 }, editor: { salida: { tipo: 'dispositivo' } } },
      { editor: { salida: { tipo: 'dispositivo', id: null, etiqueta: 'X' } } }
    ]) {
      const leida = configSchema.parse(c)
      expect(leida.reproductor.salida).toBeNull()
      expect(leida.editor.salida.tipo).toBe('karaoke')
    }
  })

  it('el renderer puede escribir las dos', () => {
    const r = configParcialRendererSchema.safeParse({
      reproductor: { salida: disp('a', 'A') },
      editor: { salida: { tipo: 'silencio', id: null, etiqueta: null } }
    })
    expect(r.success).toBe(true)
  })
})
