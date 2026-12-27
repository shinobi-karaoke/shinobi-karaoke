import { randomInt, randomUUID } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import {
  LARGO_CODIGO,
  LETRAS_CODIGO,
  Sala,
  type AjustesSala,
  type EstadoSala,
  type PuertoSala
} from '../../shared/sala'
import { abrirServidor } from './servidor'

/** Puerto preferido: así el enlace suele ser el mismo de una vez a otra. */
export const PUERTO_SALA = 47470
/** Adaptadores que no llevan a la red de casa. */
const VIRTUAL = /vethernet|virtual|vmware|vbox|docker|wsl|hyper-v|loopback|tailscale|zerotier|utun/i

/** Direcciones IPv4 de este equipo, la más probable primero. */
export function direccionesLocales(
  redes: ReturnType<typeof networkInterfaces> = networkInterfaces()
): string[] {
  return Object.entries(redes)
    .flatMap(([nombre, dirs]) =>
      (dirs ?? [])
        .filter((d) => d.family === 'IPv4' && !d.internal && !d.address.startsWith('169.254.'))
        .map((d) => ({
          ip: d.address,
          peso: (VIRTUAL.test(nombre) ? 2 : 0) + (d.address.startsWith('192.168.') ? 0 : 1)
        }))
    )
    .sort((a, b) => a.peso - b.peso)
    .map((d) => d.ip)
}

export interface DependenciasSala {
  puerto: PuertoSala
  dirPagina: string
  emitir(estado: EstadoSala | null): void
  /** Lo elegido la última vez, y cómo recordarlo. */
  preferencias?(): Pick<AjustesSala, 'youtube' | 'videos'>
  recordar?(ajustes: Pick<AjustesSala, 'youtube' | 'videos'>): void
  /** Solo para pruebas: escucha en esta dirección en lugar de en la red. */
  host?: string
}

/** La sala abierta, si la hay (ADR 0038). */
export class ServicioSala {
  private abierta: {
    sala: Sala
    codigo: string
    puerto: number
    cerrar(): Promise<void>
  } | null = null
  private cadena: Promise<unknown> = Promise.resolve()

  constructor(private readonly deps: DependenciasSala) {}

  estado(): EstadoSala | null {
    const a = this.abierta
    if (!a) return null
    const ips = this.deps.host ? [this.deps.host] : direccionesLocales()
    return a.sala.estado(ips.map((ip) => `http://${ip}:${a.puerto}/#${a.codigo}`))
  }

  abrir(): Promise<EstadoSala> {
    return this.enSerie(async () => {
      if (!this.abierta) {
        const codigo = Array.from(
          { length: LARGO_CODIGO },
          () => LETRAS_CODIGO[randomInt(LETRAS_CODIGO.length)]
        ).join('')
        const sala = new Sala(
          codigo,
          this.deps.puerto,
          randomUUID,
          () => this.difundir(),
          this.deps.preferencias?.()
        )
        const servidor = await abrirServidor({
          sala,
          dirPagina: this.deps.dirPagina,
          host: this.deps.host ?? '0.0.0.0',
          puerto: PUERTO_SALA
        })
        this.abierta = { sala, codigo, ...servidor }
        this.difundir()
      }
      return this.estado()!
    })
  }

  cerrar(): Promise<void> {
    return this.enSerie(async () => {
      const a = this.abierta
      this.abierta = null
      await a?.cerrar()
      if (a) this.difundir()
    })
  }

  configurar(ajustes: AjustesSala): void {
    this.abierta?.sala.configurar(ajustes)
    const { youtube, videos } = ajustes
    if (youtube !== undefined || videos !== undefined) {
      this.deps.recordar?.({
        ...(youtube !== undefined && { youtube }),
        ...(videos !== undefined && { videos })
      })
    }
  }

  async resolver(peticionId: string, aprobar: boolean): Promise<void> {
    await this.abierta?.sala.resolver(peticionId, aprobar)
  }

  expulsar(invitadoId: string): void {
    this.abierta?.sala.expulsar(invitadoId)
  }

  bibliotecaCambiada(): void {
    this.abierta?.sala.catalogoCambiado()
  }

  private difundir(): void {
    this.deps.emitir(this.estado())
  }

  private enSerie<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.cadena.then(fn, fn)
    this.cadena = p.catch(() => undefined)
    return p
  }
}
