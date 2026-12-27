import type { Estilo } from '@shared/estilo'
import { ControlSegmentado } from '../../../componentes/ControlSegmentado'
import base from '../../../componentes/componentes.module.css'
import estilos from '../panelEstilo.module.css'
import { T_LEGIBILIDAD as T } from './textosLegibilidad'

type Letra = Estilo['letra']

/** Contorno de la letra y fondo de lectura (propuesta 033, spec 06 «Legibilidad»). */
export function ControlesLegibilidad({
  letra,
  alCambiar
}: {
  letra: Letra
  alCambiar(letra: Letra, clave: string): void
}) {
  // Apagado se guarda como ausente: un tema de antes no cambia al abrirlo.
  const cambiar = <K extends 'contorno' | 'lectura'>(clave: K, valor: Letra[K]) => {
    const { [clave]: _anterior, ...resto } = letra
    void _anterior
    alCambiar((valor ? { ...resto, [clave]: valor } : resto) as Letra, `letra.${clave}`)
  }
  return (
    <>
      <div className={estilos.apilado} data-foco-editor="segmentado">
        <span className={base.etiqueta}>{T.contorno}</span>
        <ControlSegmentado
          etiqueta={T.contorno}
          valor={letra.contorno ?? 'no'}
          opciones={[
            { valor: 'no', etiqueta: T.sin },
            { valor: 'fino', etiqueta: T.fino },
            { valor: 'grueso', etiqueta: T.grueso }
          ]}
          onCambio={(v) => cambiar('contorno', v === 'no' ? undefined : v)}
        />
      </div>
      <div className={estilos.apilado} data-foco-editor="segmentado">
        <span className={base.etiqueta}>{T.lectura}</span>
        <ControlSegmentado
          etiqueta={T.lectura}
          valor={!letra.lectura ? 'no' : letra.lectura < 0.6 ? 'medio' : 'fuerte'}
          opciones={[
            { valor: 'no', etiqueta: T.sin },
            { valor: 'medio', etiqueta: T.medio },
            { valor: 'fuerte', etiqueta: T.fuerte }
          ]}
          onCambio={(v) => cambiar('lectura', v === 'no' ? undefined : v === 'medio' ? 0.4 : 0.7)}
        />
      </div>
      <p className={estilos.nota}>{T.ayuda}</p>
    </>
  )
}
