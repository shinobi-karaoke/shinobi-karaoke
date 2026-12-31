import { useId } from 'react'
import type { EleccionVoz } from '@shared/cancion'
import type { FuncionId } from '@shared/funciones'
import type { EstadoFuncionesIpc } from '@shared/ipc'
import { opcionesDeVoz, planDePreparacion, type PasoPlan } from '@shared/planPreparacion'
import { PedirFuncion } from '../funciones/PedirFuncion'
import estilos from './anadir.module.css'
import type { TipoAudioElegido } from './eleccion'
import { PREPARA } from './textos'

interface Props {
  tipo: TipoAudioElegido
  valor: EleccionVoz
  alCambiar(v: EleccionVoz): void
  funciones: EstadoFuncionesIpc
}

function textoPaso(p: PasoPlan, e: EleccionVoz, falta: boolean): [string, string?] {
  const T = PREPARA.plan
  switch (p.paso) {
    case 'separar':
      return [T.separar, falta ? T.separarEspera : undefined]
    case 'buscar_letra':
      return [T.buscar, p.siFalta === 'transcribir' ? T.siFaltaVoz : T.siFaltaPegar]
    case 'usar_letra_pegada':
      return [T.pegar]
    case 'transcribir':
      return [T.transcribir, T.dudosos]
    case 'sincronizar':
      return [T.sincronizar, e.mezcla ? `${T.porLinea} ${T.dudosas}` : T.dudosas]
    case 'tiempos':
      return p.de === 'letra_encontrada'
        ? [T.tiemposLetra, T.tiemposLetraAyuda]
        : p.de === 'editor'
          ? [T.tiemposEditor]
          : [T.tiemposAprox, T.tiemposAproxAyuda]
    case 'revisar':
      return [T.revisar]
  }
}

/** «Cómo se prepara» (docs/ux/03 · Funciones opcionales): idioma, letra, tiempos y lo que hará la app. */
export function ComoSePrepara({ tipo, valor, alCambiar, funciones }: Props) {
  const id = useId()
  const conVoz = tipo === 'voz'
  // Una función que se está descargando ya cuenta: la canción la esperará.
  const contables: FuncionId[] = [...funciones.instaladas, ...funciones.pendientes]
  const puede = opcionesDeVoz(tipo, valor.idioma, contables)
  const otro = valor.idioma === 'otro'
  const plan = planDePreparacion(
    {
      tipo,
      letra: valor.letra,
      transcribirSiFalta: valor.transcribir_si_falta,
      sincronizar: valor.sincronizar,
      idioma: valor.idioma,
      mezclaIdiomas: valor.mezcla
    },
    contables
  )
  const cambiar = (c: Partial<EleccionVoz>) => {
    const v = { ...valor, ...c }
    if (v.letra === 'transcribir' && !opcionesDeVoz(tipo, v.idioma, contables).transcribir)
      v.letra = 'buscar'
    alCambiar(v)
  }
  const letras = [
    { v: 'buscar' as const, t: PREPARA.buscar, a: PREPARA.buscarAyuda, activa: true },
    { v: 'pegar' as const, t: PREPARA.pegar, a: PREPARA.pegarAyuda, activa: true },
    ...(conVoz
      ? [
          {
            v: 'transcribir' as const,
            t: PREPARA.transcribir,
            a: PREPARA.transcribirAyuda,
            activa: puede.transcribir
          }
        ]
      : [])
  ]
  return (
    <section className={estilos.prepara} aria-labelledby={`${id}-t`} data-como-se-prepara>
      <h2 id={`${id}-t`} className="t-subtitulo">
        {PREPARA.titulo}
      </h2>
      {conVoz && (
        <div className={estilos.preparaBloque}>
          <label className={estilos.preparaCampo}>
            {PREPARA.idioma}
            <select
              value={valor.idioma ?? ''}
              onChange={(e) =>
                cambiar({ idioma: (e.target.value || null) as EleccionVoz['idioma'] })
              }
            >
              {PREPARA.idiomas.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          {otro ? (
            <p className={estilos.ayuda}>{PREPARA.otroAyuda}</p>
          ) : (
            <label className={estilos.casillaTrato}>
              <input
                type="checkbox"
                checked={valor.mezcla}
                onChange={(e) => cambiar({ mezcla: e.target.checked })}
              />
              <span>
                {PREPARA.mezcla}
                {valor.mezcla && <span className={estilos.ayuda}>{PREPARA.mezclaAyuda}</span>}
              </span>
            </label>
          )}
        </div>
      )}
      <fieldset className={estilos.tipoAudio}>
        <legend>{PREPARA.letra}</legend>
        <div className={estilos.tarjetasTipo}>
          {letras.map((o) => (
            <label key={o.v} className={estilos.tarjetaTipo}>
              <input
                type="radio"
                name={`${id}-letra`}
                checked={valor.letra === o.v}
                disabled={!o.activa}
                aria-label={o.t}
                aria-describedby={`${id}-${o.v}`}
                onChange={() => cambiar({ letra: o.v })}
              />
              <span>
                <strong>{o.t}</strong>
                <span id={`${id}-${o.v}`} className={estilos.ayuda}>
                  {o.a}
                </span>
              </span>
            </label>
          ))}
        </div>
        {valor.letra === 'buscar' && puede.transcribir && (
          <label className={estilos.casillaTrato}>
            <input
              type="checkbox"
              checked={valor.transcribir_si_falta}
              onChange={(e) => cambiar({ transcribir_si_falta: e.target.checked })}
            />
            <span>{PREPARA.siFalta}</span>
          </label>
        )}
        {conVoz && !otro && (
          <PedirFuncion id="transcribir" estado={funciones}>
            {PREPARA.pideTranscribir}
          </PedirFuncion>
        )}
      </fieldset>
      {conVoz && !otro && (
        <div className={estilos.preparaBloque}>
          {puede.sincronizar && (
            <label className={estilos.casillaTrato}>
              <input
                type="checkbox"
                checked={valor.sincronizar}
                onChange={(e) => cambiar({ sincronizar: e.target.checked })}
              />
              <span>{PREPARA.sincronizar}</span>
            </label>
          )}
          {puede.sincronizar && valor.sincronizar && (
            <label className={estilos.casillaTrato}>
              <input
                type="checkbox"
                checked={valor.coros === true}
                onChange={(e) => cambiar({ coros: e.target.checked ? true : undefined })}
              />
              <span>
                {PREPARA.coros}
                {valor.coros && <span className={estilos.ayuda}>{PREPARA.corosAyuda}</span>}
              </span>
            </label>
          )}
          <PedirFuncion id="sincronizar" estado={funciones}>
            {PREPARA.pideSincronizar}
          </PedirFuncion>
        </div>
      )}
      <div className={estilos.preparaBloque}>
        <h3 id={`${id}-plan`}>{PREPARA.haremos}</h3>
        <ol className={estilos.plan} aria-labelledby={`${id}-plan`}>
          {plan.pasos.map((p) => {
            const [t, a] = textoPaso(p, valor, !funciones.instaladas.includes('separar'))
            return (
              <li key={p.paso}>
                {t}
                {a && <span className={estilos.ayuda}>{a}</span>}
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
