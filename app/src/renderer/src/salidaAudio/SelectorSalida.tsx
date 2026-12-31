import { useId, type ReactNode } from 'react'
import {
  buscarDispositivo,
  mismaSalida,
  type ListaSalidas,
  type SalidaDelSistema,
  type SalidaEditor
} from '@shared/salidaAudio'
import { useSalidaAudio, useSalidaEfectivaEditor, useSumideroKaraoke } from './contexto'
import estilos from './salidaAudio.module.css'
import { nombreDe, SAL } from './textos'

const VACIA: ListaSalidas = { dispositivos: [], predeterminada: null }
const PRE = 'd:'

/** Las opciones de dispositivo; el elegido que no está conectado sigue a la vista. */
function opciones(
  lista: ListaSalidas,
  guardado: { id: string | null; etiqueta: string | null } | null
): { valor: string; nodos: ReactNode } {
  const actual = guardado && buscarDispositivo(guardado, lista)
  const falta = guardado && !actual
  return {
    valor: guardado ? PRE + (actual?.id ?? guardado.id ?? '') : '',
    nodos: (
      <>
        {lista.dispositivos.map((d) => (
          <option key={d.id} value={PRE + d.id}>
            {nombreDe(d.etiqueta)}
          </option>
        ))}
        {falta && (
          <option value={PRE + (guardado.id ?? '')}>
            {SAL.sinConectar(nombreDe(guardado.etiqueta))}
          </option>
        )}
      </>
    )
  }
}

const elegido = (valor: string, lista: ListaSalidas): SalidaDelSistema | undefined =>
  lista.dispositivos.find((d) => PRE + d.id === valor)

/** «Salida del karaoke» (spec 15): panel de la cola, sala, apertura y Ajustes. */
export function SelectorSalidaKaraoke({ ayuda }: { ayuda?: ReactNode }) {
  const id = useId()
  const { lista: leida, karaoke, fijarKaraoke } = useSalidaAudio()
  const lista = leida ?? VACIA
  const { valor, nodos } = opciones(lista, karaoke)
  const falta = leida !== null && karaoke !== null && !buscarDispositivo(karaoke, lista)
  const conTexto = falta || ayuda !== undefined
  return (
    <div className={estilos.campo}>
      <label htmlFor={id}>{SAL.karaoke}</label>
      <select
        id={id}
        className={estilos.selector}
        aria-describedby={conTexto ? `${id}-ayuda` : undefined}
        value={valor}
        onChange={(e) => {
          const d = elegido(e.target.value, lista)
          if (d) void fijarKaraoke({ id: d.id, etiqueta: d.etiqueta })
          else if (e.target.value === '') void fijarKaraoke(null)
        }}
      >
        <option value="">
          {SAL.predeterminada(lista.predeterminada && nombreDe(lista.predeterminada.etiqueta))}
        </option>
        {nodos}
      </select>
      {conTexto && (
        <p id={`${id}-ayuda`} className={falta ? estilos.aviso : estilos.ayuda}>
          {falta ? SAL.karaokeFalta : ayuda}
        </p>
      )}
    </div>
  )
}

const aSalidaEditor = (valor: string, lista: ListaSalidas): SalidaEditor | null => {
  if (valor === 'karaoke' || valor === 'silencio') return { tipo: valor, id: null, etiqueta: null }
  const d = elegido(valor, lista)
  return d ? { tipo: 'dispositivo', id: d.id, etiqueta: d.etiqueta } : null
}

/** «Salida del editor» (spec 15): transporte del editor y Ajustes. */
export function SelectorSalidaEditor({
  haySesion,
  sinMisma = false,
  ayuda,
  fallo = false
}: {
  haySesion: boolean
  /** Con el editor abierto durante la sesión: elegir la del karaoke lo bloquearía. */
  sinMisma?: boolean
  ayuda?: ReactNode
  fallo?: boolean
}) {
  const id = useId()
  const { lista: leida, editor, fijarEditor } = useSalidaAudio()
  const { motivo } = useSalidaEfectivaEditor(haySesion)
  const lista = leida ?? VACIA
  const { valor, nodos } = opciones(lista, editor.tipo === 'dispositivo' ? editor : null)
  // Con «La misma» y la otra pantalla abierta, el editor está bloqueado: no hay nada que explicar aquí.
  const problema = fallo
    ? SAL.fallo
    : motivo && editor.tipo === 'dispositivo'
      ? SAL.motivo[motivo]
      : null
  const texto = problema ?? ayuda
  return (
    <div className={estilos.campo}>
      <label htmlFor={id}>{SAL.editor}</label>
      <select
        id={id}
        className={estilos.selector}
        aria-describedby={texto ? `${id}-ayuda` : undefined}
        value={editor.tipo === 'dispositivo' ? valor : editor.tipo}
        onChange={(e) => {
          const nueva = aSalidaEditor(e.target.value, lista)
          if (nueva) void fijarEditor(nueva)
        }}
      >
        <option value="karaoke" disabled={sinMisma}>
          {SAL.misma}
        </option>
        {nodos}
        <option value="silencio">{SAL.silencio}</option>
      </select>
      {texto && (
        <p id={`${id}-ayuda`} className={problema ? estilos.aviso : estilos.ayuda}>
          {texto}
        </p>
      )}
    </div>
  )
}

/** Lista del aviso de bloqueo: solo salidas que dejan editar mientras suena el karaoke. */
export function ElegirOtraSalida({
  vacio,
  valor,
  alElegir
}: {
  vacio: string
  valor: string
  alElegir(valor: string, salida: SalidaEditor | null): void
}) {
  const id = useId()
  const { lista: leida } = useSalidaAudio()
  const delKaraoke = useSumideroKaraoke()
  const lista = leida ?? VACIA
  return (
    <div className={`${estilos.campo} ${estilos.enAviso}`}>
      <label htmlFor={id}>{SAL.editor}</label>
      <select
        id={id}
        className={estilos.selector}
        value={valor}
        onChange={(e) => alElegir(e.target.value, aSalidaEditor(e.target.value, lista))}
      >
        <option value="">{vacio}</option>
        {lista.dispositivos
          .filter((d) => !mismaSalida(d.id, delKaraoke, lista))
          .map((d) => (
            <option key={d.id} value={PRE + d.id}>
              {nombreDe(d.etiqueta)}
            </option>
          ))}
        <option value="silencio">{SAL.silencio}</option>
      </select>
    </div>
  )
}
