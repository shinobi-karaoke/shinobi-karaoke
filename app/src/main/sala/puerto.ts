import type { ServicioBiblioteca } from '../biblioteca'
import type { ServicioSesion } from '../sesion'
import type { PuertoSala, YoutubeSala } from '../../shared/sala'
import type { EntradaIpc } from '../../shared/sesion'
import { ErrorCola } from '../sesion/cola'
import { ErrorSesion } from '../sesion/servicio'
import { ErrorSala } from '../../shared/sala'

const deEntrada = (e: EntradaIpc): ReturnType<PuertoSala['cola']>['pendientes'][number] => ({
  id: e.entradaId,
  titulo: e.titulo,
  artista: e.artista,
  ...(e.canta ? { canta: e.canta } : {})
})

/** La biblioteca y la cola, vistas desde la sala: solo las canciones listas y sin daños. */
export function puertoDeSala(
  biblioteca: Pick<ServicioBiblioteca, 'listar'>,
  sesion: Pick<ServicioSesion, 'estadoPrincipal' | 'agregar' | 'quitar'>,
  youtube?: YoutubeSala
): PuertoSala {
  return {
    ...(youtube ? { youtube } : {}),
    catalogo: () =>
      biblioteca
        .listar()
        .filter((c) => c.estado === 'lista' && !c.danada)
        .map((c) => ({
          id: c.id,
          titulo: c.titulo,
          artista: c.artista,
          duracionMs: c.duracionMs ?? 0
        }))
        .sort((a, b) => a.titulo.localeCompare(b.titulo, 'es')),
    cola: () => {
      const e = sesion.estadoPrincipal()
      return { suena: e.activa && deEntrada(e.activa), pendientes: e.pendientes.map(deEntrada) }
    },
    agregar: async (cancionId, canta) => {
      try {
        return (await sesion.agregar(cancionId, 'final', canta)).entradaId
      } catch (e) {
        if (e instanceof ErrorCola || e instanceof ErrorSesion) {
          throw new ErrorSala(e.codigo === 'COLA_LLENA' ? 'COLA_LLENA' : 'CANCION_NO_DISPONIBLE')
        }
        throw e
      }
    },
    quitar: async (id) => {
      await sesion.quitar(id)
    }
  }
}
