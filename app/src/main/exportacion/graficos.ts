import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import type { FormatoId, GraficosIpc } from '../../shared/exportacion'
import { escribirJsonAtomico, leerJson } from '../persistencia'
import type { OpcionesEjecucion } from '../trabajos/worker'

/** Los que se han medido (ADR 0050 §4): vienen activados. Los demás funcionan, pero los elige el usuario. */
const RECOMENDADOS: readonly string[] = ['av1_nvenc']

/** Lo que `perfiles()` espera a la prueba; lo que falte sale `no_comprobado`. */
export const ESPERA_GRAFICOS_MS = 10_000
/** Tope de la prueba: un controlador averiado puede no responder nunca. */
export const PLAZO_GRAFICOS_MS = 60_000

const resultadoSchema = z.object({
  clave: z.string().nullable(),
  codificadores: z.object({
    mkv_av1: z.string().nullable(),
    webm_vp9: z.string().nullable()
  })
})
type Codificadores = z.infer<typeof resultadoSchema>['codificadores']

export interface DependenciasGraficos {
  ejecutar(
    comando: string,
    args: Record<string, unknown>,
    opciones?: OpcionesEjecucion
  ): Promise<Record<string, unknown>>
  dirDatos: string
  registrar?(nivel: 'info' | 'aviso' | 'error', mensaje: string): void
  esperaMs?: number
  plazoMs?: number
}

/**
 * Qué codificadores de la tarjeta gráfica funcionan (ADR 0050 §2). El worker los prueba en su propio
 * proceso, así que un controlador que se cuelga o se cae no afecta a nada más. El resultado se guarda en
 * `exportacion/graficos.json` y el worker lo da por bueno mientras no cambien la tarjeta, el controlador
 * ni PyAV.
 */
export class SondeoGraficos {
  private readonly ruta: string
  private prueba: Promise<void> | null = null
  private codificadores: Codificadores | null = null
  /** Falló un video en esta sesión: no se vuelve a ofrecer hasta reiniciar. */
  private fallo = false

  constructor(private readonly deps: DependenciasGraficos) {
    this.ruta = join(deps.dirDatos, 'exportacion', 'graficos.json')
  }

  /** Lanza la prueba una vez por arranque y la espera como mucho `esperaMs`. Nunca rechaza. */
  async comprobar(): Promise<void> {
    this.prueba ??= this.probar()
    let t: NodeJS.Timeout | undefined
    const tope = new Promise<void>((res) => {
      t = setTimeout(res, this.deps.esperaMs ?? ESPERA_GRAFICOS_MS)
    })
    await Promise.race([this.prueba, tope]).finally(() => clearTimeout(t))
  }

  /** El codificador para ese formato, o `null` si hay que usar el de siempre. */
  codificador(formato: FormatoId): string | null {
    if (this.fallo || formato === 'mp4_h264') return null
    return this.codificadores?.[formato] ?? null
  }

  marcarFallo(): void {
    this.fallo = true
  }

  estado(): GraficosIpc {
    const de = (formato: 'mkv_av1' | 'webm_vp9'): GraficosIpc[typeof formato] => {
      const codificador = this.codificador(formato)
      if (codificador !== null) {
        return {
          disponible: true,
          motivo: null,
          recomendado: RECOMENDADOS.includes(codificador)
        }
      }
      const c = this.codificadores
      const motivo = !c
        ? 'no_comprobado'
        : this.fallo && c[formato]
          ? 'fallo'
          : formato === 'webm_vp9' && c.mkv_av1
            ? 'formato'
            : 'sin_codificador'
      return { disponible: false, motivo, recomendado: false }
    }
    return { mkv_av1: de('mkv_av1'), webm_vp9: de('webm_vp9') }
  }

  private async probar(): Promise<void> {
    const corte = new AbortController()
    const t = setTimeout(() => corte.abort(), this.deps.plazoMs ?? PLAZO_GRAFICOS_MS)
    try {
      const guardado = await leerJson(this.ruta, (j) => resultadoSchema.parse(j))
      const r = await this.deps.ejecutar(
        'codificadores-graficos',
        guardado.ok ? { anterior: guardado.datos } : {},
        { señal: corte.signal, prioridad: 'baja' }
      )
      const nuevo = resultadoSchema.parse(r)
      this.codificadores = nuevo.codificadores
      if (r.probado === false) return
      this.deps.registrar?.(
        'info',
        `exportación: codificadores de la tarjeta gráfica: AV1 ${nuevo.codificadores.mkv_av1 ?? 'no'}, VP9 ${nuevo.codificadores.webm_vp9 ?? 'no'}`
      )
      // Sin clave no se sabría cuándo caduca.
      if (nuevo.clave === null) return
      await mkdir(dirname(this.ruta), { recursive: true })
      await escribirJsonAtomico(this.ruta, nuevo)
    } catch (e) {
      // Sin motor de audio no se ha probado nada: la próxima vez se vuelve a intentar.
      if ((e as { codigo?: string } | null)?.codigo === 'RUNTIME_NO_DISPONIBLE') this.prueba = null
      const mensaje = (e as { mensaje?: string } | null)?.mensaje ?? String(e)
      this.deps.registrar?.(
        'aviso',
        `exportación: falló la prueba de la tarjeta gráfica: ${mensaje}`
      )
    } finally {
      clearTimeout(t)
    }
  }
}
