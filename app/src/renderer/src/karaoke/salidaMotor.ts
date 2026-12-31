import type { Sumidero } from '@shared/salidaAudio'

type ContextoConSalida = AudioContext & {
  setSinkId?(id: string | { type: 'none' }): Promise<void>
}

const cerrado = (c: AudioContext): boolean => c.state === 'closed'

/**
 * Lleva un `AudioContext` a la salida pedida (ADR 0048 §2). Los cambios van de uno en uno y solo cuenta
 * el último. Sin pedir nada, no toca el contexto: suena por la predeterminada, como siempre.
 */
export class SalidaMotor {
  private contexto: ContextoConSalida | null = null
  private deseada: Sumidero = ''
  private aplicada: Sumidero = ''
  private enCurso: Promise<void> | null = null

  constructor(
    /** Qué usar si la elegida falla: `''` (predeterminada) o `null` (silencio). */
    private readonly respaldo: Sumidero,
    private readonly alFallar: (fallo: boolean) => void = () => undefined
  ) {}

  conectar(contexto: AudioContext): void {
    this.contexto = contexto
    this.aplicar()
  }

  fijar(sumidero: Sumidero): void {
    if (sumidero === this.deseada) return
    this.deseada = sumidero
    this.alFallar(false)
    this.aplicar()
  }

  /** Cambio en marcha, para no empezar a sonar por la salida anterior; `null` si no hay ninguno. */
  pendiente(): Promise<void> | null {
    return this.enCurso
  }

  private aplicar(): void {
    if (!this.contexto || this.enCurso || this.aplicada === this.deseada) return
    this.enCurso = this.cambiar(this.contexto).finally(() => {
      this.enCurso = null
    })
  }

  private async cambiar(contexto: ContextoConSalida): Promise<void> {
    while (this.aplicada !== this.deseada && !cerrado(contexto)) {
      const destino = this.deseada
      if (await this.poner(contexto, destino)) {
        this.aplicada = destino
        continue
      }
      if (cerrado(contexto)) return
      await this.poner(contexto, this.respaldo)
      // Se da por atendida: se reintenta cuando se pida otra o cuando el dispositivo vuelva.
      this.aplicada = destino
      if (this.deseada === destino) this.alFallar(true)
    }
  }

  private async poner(contexto: ContextoConSalida, s: Sumidero): Promise<boolean> {
    try {
      if (!contexto.setSinkId) return false
      await contexto.setSinkId(s === null ? { type: 'none' } : s)
      return true
    } catch (e) {
      if (!cerrado(contexto)) console.warn('No se pudo cambiar la salida de audio.', e)
      return false
    }
  }
}
