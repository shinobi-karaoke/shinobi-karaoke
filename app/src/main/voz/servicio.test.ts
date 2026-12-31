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
