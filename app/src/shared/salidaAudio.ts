/**
 * Salidas de audio del karaoke y del editor (ADR 0048): esquemas y reglas puras. Los dispositivos se
 * buscan por id y, si no está (otro origen o perfil), por nombre.
 */
import { z } from 'zod'

const idSchema = z.string().min(1).max(200)
const etiquetaSchema = z.string().max(200)

export const dispositivoAudioSchema = z.strictObject({ id: idSchema, etiqueta: etiquetaSchema })
export type DispositivoAudio = z.infer<typeof dispositivoAudioSchema>

export const TIPOS_SALIDA_EDITOR = ['karaoke', 'dispositivo', 'silencio'] as const
/** Plana y siempre completa: la configuración fusiona los objetos campo a campo. */
export const salidaEditorSchema = z.strictObject({
  tipo: z.enum(TIPOS_SALIDA_EDITOR),
  id: idSchema.nullable(),
  etiqueta: etiquetaSchema.nullable()
})
export type SalidaEditor = z.infer<typeof salidaEditorSchema>

export const SALIDA_EDITOR_PREDETERMINADA: SalidaEditor = {
  tipo: 'karaoke',
  id: null,
  etiqueta: null
}

/** Lectura tolerante de `config.editor.salida`: sin dispositivo reconocible, la del karaoke. */
export const salidaEditorGuardadaSchema = salidaEditorSchema
  .refine((s) => s.tipo !== 'dispositivo' || s.id !== null)
  .catch(SALIDA_EDITOR_PREDETERMINADA)

/** Lo que se pasa al motor: `''` = predeterminada del sistema, un id, o `null` = silencio. */
export type Sumidero = string | null

/** Lo que interesa de `enumerateDevices()`. */
export interface SalidaDelSistema {
  id: string
  etiqueta: string
  grupo: string
}

export interface ListaSalidas {
  /** Dispositivos concretos, sin las entradas «default» y «communications» de Chromium. */
  dispositivos: SalidaDelSistema[]
  /** El dispositivo que es ahora la predeterminada, si el sistema permite saberlo. */
  predeterminada: SalidaDelSistema | null
}

const ALIAS = new Set(['default', 'communications'])

export function listaDeSalidas(
  crudos: readonly { kind: string; deviceId: string; label: string; groupId: string }[]
): ListaSalidas {
  const salidas = crudos
    .filter((d) => d.kind === 'audiooutput' && d.deviceId !== '')
    .map((d) => ({ id: d.deviceId, etiqueta: d.label.slice(0, 200), grupo: d.groupId }))
  const dispositivos = salidas.filter((d) => !ALIAS.has(d.id))
  const alias = salidas.find((d) => d.id === 'default')
  // «Default - Altavoces»: el nombre manda y el grupo desempata (altavoces y HDMI pueden compartirlo).
  const candidatas = alias
    ? dispositivos.filter((d) => d.etiqueta !== '' && alias.etiqueta.endsWith(d.etiqueta))
    : []
  return {
    dispositivos,
    predeterminada:
      candidatas.find((d) => d.grupo === alias?.grupo) ??
      (candidatas.length === 1 ? candidatas[0]! : null)
  }
}

/** El dispositivo guardado entre los conectados: por id y, si no, por nombre. */
export function buscarDispositivo(
  guardado: { id: string | null; etiqueta: string | null },
  lista: ListaSalidas
): SalidaDelSistema | null {
  return (
    lista.dispositivos.find((d) => d.id === guardado.id) ??
    (guardado.etiqueta
      ? (lista.dispositivos.find((d) => d.etiqueta === guardado.etiqueta) ?? null)
      : null)
  )
}

/** Por dónde suena el karaoke: el elegido o, si no está conectado, la predeterminada. */
export function sumideroKaraoke(guardado: DispositivoAudio | null, lista: ListaSalidas): string {
  return guardado ? (buscarDispositivo(guardado, lista)?.id ?? '') : ''
}

/** Los dos salen por el mismo aparato, hasta donde se puede saber. */
export function mismaSalida(a: Sumidero, b: Sumidero, lista: ListaSalidas): boolean {
  if (a === null || b === null) return false
  if (a === b) return true
  const real = (s: string): string | null => (s === '' ? (lista.predeterminada?.id ?? null) : s)
  const ra = real(a)
  return ra !== null && ra === real(b)
}

export interface SalidaEfectivaEditor {
  sumidero: Sumidero
  /** Por qué no suena por donde se eligió. */
  motivo: 'falta' | 'faltaSesion' | 'coincide' | null
}

/**
 * Por dónde suena el editor. Con sesión nunca sale por el dispositivo del karaoke ni cae en la
 * predeterminada: se queda en silencio (ADR 0048 §7).
 */
export function salidaEfectivaEditor(
  editor: SalidaEditor,
  karaoke: DispositivoAudio | null,
  lista: ListaSalidas,
  haySesion: boolean
): SalidaEfectivaEditor {
  if (editor.tipo === 'silencio') return { sumidero: null, motivo: null }
  const delKaraoke = sumideroKaraoke(karaoke, lista)
  if (editor.tipo === 'karaoke') {
    return haySesion
      ? { sumidero: null, motivo: 'coincide' }
      : { sumidero: delKaraoke, motivo: null }
  }
  const elegido = buscarDispositivo(editor, lista)
  if (!elegido) {
    return haySesion ? { sumidero: null, motivo: 'faltaSesion' } : { sumidero: '', motivo: 'falta' }
  }
  return haySesion && mismaSalida(elegido.id, delKaraoke, lista)
    ? { sumidero: null, motivo: 'coincide' }
    : { sumidero: elegido.id, motivo: null }
}

/** El editor no comparte la salida del karaoke: se puede editar durante la sesión (ADR 0048 §6). */
export const editorAparte = (editor: SalidaEditor): boolean => editor.tipo !== 'karaoke'
