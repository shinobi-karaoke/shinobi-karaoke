import type { EstadoFuncionesIpc } from '@shared/ipc'

/** Estado de funciones para pruebas: equipo de 16 GB sin NVIDIA y nada instalado. */
export const estadoFunciones = (extra: Partial<EstadoFuncionesIpc> = {}): EstadoFuncionesIpc => ({
  instaladas: [],
  pendientes: [],
  actual: null,
  error: null,
  ramBytes: 16 * 2 ** 30,
  gpu: null,
  espacioLibre: 60e9,
  bytesBasico: 150e6,
  bytesIa: 240e6,
  espacioBasico: 1e9,
  espacioIa: 4e9,
  catalogo: [
    { id: 'separar', bytes: 913e6, disponible: true, aptitud: 'lento' },
    { id: 'sincronizar', bytes: 1.26e9, disponible: true, aptitud: 'bien' },
    { id: 'transcribir', bytes: 1.7e9, disponible: true, aptitud: 'bien' }
  ],
  ...extra
})
