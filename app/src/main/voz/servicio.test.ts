import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { configPredeterminada } from '../../shared/config'
import { sinLetra } from '../../shared/__fixtures__'
import type { ProgresoVozIpc } from '../../shared/ipc'
import type { ejecutar } from '../trabajos/worker'
import { ServicioVoz } from './servicio'

const LINEAS = [{ id: 'a', texto: 'hola luna que no te olvida' }]

function montar(o: { perfil?: 'cpu' | 'cuda'; modelos?: ('sincronizar' | 'transcribir')[] } = {}) {
  const cancion = sinLetra()
  const config = configPredeterminada()
  config.instalacion.estado = 'completa'
  config.instalacion.perfil_hardware = o.perfil ?? 'cuda'
  config.separacion.modelos_descargados = ['calidad']
  config.funciones.modelos = o.modelos ?? ['sincronizar', 'transcribir']
  const trabajador = vi.fn<typeof ejecutar>(async () => ({ lineas: [] }))
  const eventos: ProgresoVozIpc[] = []
  const servicio = new ServicioVoz({
    biblioteca: { obtener: () => cancion, rutaVozSeparada: () => 'pistas/voz.opus' },
    dirBiblioteca: '/b',
    config: { obtener: () => config },
    dirModelos: '/m',
    ejecutar: trabajador,
    emitir: (p) => eventos.push(p)
  })
  return { cancion, servicio, trabajador, eventos }
}

describe('ServicioVoz', () => {
  it('pide las palabras con el idioma detectado y el modelo de su función', async () => {
    const t = montar()
    await t.servicio.sincronizar('x', LINEAS)
    const [comando, args] = t.trabajador.mock.calls[0]!
    expect(comando).toBe('alinear-letra')
    expect(args).toMatchObject({
      // Absoluta: el worker rechaza una ruta relativa.
      entrada: join('/b', 'x', 'pistas/voz.opus'),
      dispositivo: 'cuda',
      lineas: [{ id: 'a', idioma: 'es', palabras: ['hola', 'luna', 'que', 'no', 'te', 'olvida'] }]
    })
    expect(String(args.modelo_dir)).toMatch(/sincronizar$/)
    expect(t.eventos.at(-1)?.fase).toBe('fin')
  })

  it('sin memoria gráfica repite con el procesador', async () => {
    const t = montar()
    t.trabajador.mockRejectedValueOnce({ codigo: 'MEMORIA_INSUFICIENTE' })
    await t.servicio.sincronizar('x', LINEAS)
    expect(t.trabajador.mock.calls.map((c) => c[1].dispositivo)).toEqual(['cuda', 'cpu'])
  })

  it('rechaza sin la función, en otro idioma y dos veces la misma canción', async () => {
    const sin = montar({ modelos: [] })
    await expect(sin.servicio.transcribir('x')).rejects.toMatchObject({
      codigo: 'MODELO_NO_DISPONIBLE'
    })
    const t = montar()
    const primera = t.servicio.sincronizar('x', LINEAS)
    await expect(t.servicio.transcribir('x')).rejects.toMatchObject({ codigo: 'EN_CURSO' })
    await primera
    t.cancion.fuente.eleccion = {
      idioma: 'otro',
      mezcla: false,
      letra: 'buscar',
      transcribir_si_falta: true,
      sincronizar: true
    }
    await expect(t.servicio.sincronizar('x', LINEAS)).rejects.toMatchObject({
      codigo: 'IDIOMA_NO_ADMITIDO'
    })
  })

  it('va de una en una y cancelar en espera no lanza el worker', async () => {
    const t = montar()
    let soltar!: () => void
    t.trabajador.mockImplementationOnce(
      () => new Promise((r) => (soltar = () => r({ lineas: [] })))
    )
    const a = t.servicio.sincronizar('a', LINEAS)
    const b = t.servicio.sincronizar('b', LINEAS)
    await vi.waitFor(() => expect(t.trabajador).toHaveBeenCalledTimes(1))
    expect(t.servicio.enUso('sincronizar')).toBe(true)
    t.servicio.cancelar('b')
    soltar()
    await a
    await expect(b).rejects.toMatchObject({ codigo: 'CANCELADO' })
    expect(t.trabajador).toHaveBeenCalledTimes(1)
    expect(t.servicio.enUso('sincronizar')).toBe(false)
  })
})

describe('palabras de coro y voz sin letra (ADR 0049)', () => {
  const eleccion = {
    idioma: 'es' as const,
    mezcla: false,
    letra: 'buscar' as const,
    transcribir_si_falta: true,
    sincronizar: true
  }

  it('«Tiene coros de apoyo» trata como coro lo que va entre paréntesis; sin ella, solo lo marcado', async () => {
    const t = montar()
    const lineas = [
      { id: 'a', texto: 'hola luna (hola luna)' },
      { id: 'b', texto: 'canta el río', coro: [2] }
    ]
    await t.servicio.sincronizar('x', lineas)
    t.cancion.fuente.eleccion = { ...eleccion, coros: true }
    await t.servicio.sincronizar('x', lineas)
    const coros = t.trabajador.mock.calls.map((c) =>
      (c[1].lineas as { coro?: number[] }[]).map((l) => l.coro)
    )
    expect(coros).toEqual([
      [undefined, [2]],
      [[2, 3], [2]]
    ])
  })

  it('completa solo los tramos pedidos y descarta lo que no encaja con la voz', async () => {
    const t = montar()
    t.cancion.fuente.eleccion = eleccion
    const p = { inicio_ms: 5000, fin_ms: 5400, confianza: 0.8 }
    t.trabajador
      .mockResolvedValueOnce({
        idioma: 'es',
        lineas: [
          { tramo: 0, texto: 'vuelve luna', dudosa: false },
          { tramo: 1, texto: 'gracias por todo', dudosa: false }
        ]
      })
      .mockResolvedValueOnce({
        lineas: [
          { id: '0', inicio_ms: 5000, fin_ms: 6000, confianza: 0.7, palabras: [p, null] },
          { id: '1', inicio_ms: 9000, fin_ms: 9900, confianza: 0.2, palabras: [p, p, p] }
        ]
      })
    const r = await t.servicio.completar('x', [
      { desde_ms: 5000, hasta_ms: 6000 },
      { desde_ms: 9000, hasta_ms: 10_000 }
    ])
    expect(r).toEqual([
      [
        {
          texto: 'vuelve luna',
          inicio_ms: 5000,
          fin_ms: 6000,
          confianza: 0.7,
          palabras: [{ inicio_ms: 5000, fin_ms: 5400 }, null]
        }
      ],
      []
    ])
    expect(t.trabajador.mock.calls[0]![1].tramos).toEqual([
      [5000, 6000],
      [9000, 10_000]
    ])
    expect((t.trabajador.mock.calls[1]![1].lineas as { ventana: number[] }[])[0]!.ventana).toEqual([
      4700, 6300
    ])
  })

  it('sin la función de escribir no se puede completar', async () => {
    const t = montar({ modelos: ['sincronizar'] })
    await expect(
      t.servicio.completar('x', [{ desde_ms: 0, hasta_ms: 1000 }])
    ).rejects.toMatchObject({ codigo: 'MODELO_NO_DISPONIBLE' })
  })
})
