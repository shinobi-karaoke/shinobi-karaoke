import { useEffect, useState } from 'react'
import { enlaceCambios, NOVEDADES, tocaMostrarNovedades } from '@shared/novedades'
import { Boton } from '../../componentes/Boton'
import { Dialogo } from '../../componentes/Dialogo'
import { useNavegacion } from '../../navegacion/estado'
import { pesoDe, tamano } from '../funciones/modelo'
import { Aptitud, Instalado } from '../funciones/Piezas'
import { FN, FUNCION } from '../funciones/textos'
import { useFunciones } from '../funciones/useFunciones'
import estilos from './novedades.module.css'

/** Textos de docs/ux/14. */
const NOV = {
  titulo: (v: string | null) => (v ? `Novedades de la versión ${v}` : 'Novedades'),
  ayuda:
    'Lo que ya usabas sigue igual. Las funciones nuevas con modelo no se descargan hasta que tú lo pidas.',
  descargando: 'Descargando. Sigue en Ajustes.',
  abrirFunciones: 'Abrir Funciones y modelos',
  todos: 'Ver todos los cambios',
  entendido: 'Entendido',
  ver: 'Ver las novedades',
  verAyuda: 'Lo más importante de la versión que tienes instalada.'
} as const

export function DialogoNovedades({ alCerrar }: { alCerrar(): void }) {
  const { estado } = useFunciones()
  const { ir } = useNavegacion()
  return (
    <Dialogo
      abierto
      titulo={NOV.titulo(NOVEDADES.version)}
      onCancelar={alCerrar}
      enfoqueInicial="[data-entendido]"
      acciones={
        <>
          <Boton
            variante="fantasma"
            onClick={() =>
              void window.shinobi.sistema
                .abrirEnlace(enlaceCambios(NOVEDADES.version))
                .catch(() => undefined)
            }
          >
            {NOV.todos}
          </Boton>
          <Boton variante="primario" data-entendido onClick={alCerrar}>
            {NOV.entendido}
          </Boton>
        </>
      }
    >
      <p>{NOV.ayuda}</p>
      <ul className={estilos.puntos}>
        {NOVEDADES.puntos.map((n) => {
          const f = estado?.catalogo.find((c) => c.id === n.funcion && c.disponible)
          return (
            <li key={n.titulo}>
              <h3>{n.titulo}</h3>
              <p>{n.texto}</p>
              {f &&
                estado &&
                (estado.instaladas.includes(f.id) ? (
                  <Instalado />
                ) : estado.pendientes.includes(f.id) ? (
                  <p role="status">{NOV.descargando}</p>
                ) : (
                  <>
                    <Aptitud valor={f.aptitud} estado={estado} />
                    <Boton
                      aria-label={`${FN.descargar(tamano(pesoDe(estado, [f.id]).total))}: ${FUNCION[f.id].nombre}`}
                      onClick={() =>
                        void window.shinobi.funciones.instalar([f.id]).catch(() => undefined)
                      }
                    >
                      {FN.descargar(tamano(pesoDe(estado, [f.id]).total))}
                    </Boton>
                  </>
                ))}
              {n.aFunciones && (
                <Boton
                  onClick={() => {
                    alCerrar()
                    ir({ tipo: 'ajustes' })
                  }}
                >
                  {NOV.abrirFunciones}
                </Boton>
              )}
            </li>
          )
        })}
      </ul>
    </Dialogo>
  )
}

/**
 * Las abre una vez por versión al entrar en la Biblioteca. Una instalación nueva las da por vistas: acaba
 * de elegir sus funciones.
 */
export function NovedadesAlAbrir({ instalada }: { instalada: boolean }) {
  const [abierto, setAbierto] = useState(false)
  useEffect(() => {
    const { version } = NOVEDADES
    if (version === null) return
    let activo = true
    const vistas = () =>
      void window.shinobi.config
        .actualizar({ novedades: { vista: version } })
        .catch(() => undefined)
    void Promise.all([window.shinobi.config.obtener(), window.shinobi.sistema.info()]).then(
      ([c, info]) => {
        if (!activo || info.pruebas) return
        if (!instalada) vistas()
        else if (tocaMostrarNovedades(version, c.novedades.vista, true)) {
          setAbierto(true)
          vistas()
        }
      },
      () => undefined
    )
    return () => {
      activo = false
    }
  }, [instalada])
  return abierto ? <DialogoNovedades alCerrar={() => setAbierto(false)} /> : null
}

/** Ajustes: volver a verlas. */
export function BloqueNovedades() {
  const [abierto, setAbierto] = useState(false)
  return (
    <section className={estilos.bloque} aria-labelledby="aj-novedades">
      <h2 id="aj-novedades" className="t-subtitulo">
        {NOV.titulo(null)}
      </h2>
      <p>{NOV.verAyuda}</p>
      <div>
        <Boton onClick={() => setAbierto(true)}>{NOV.ver}</Boton>
      </div>
      {abierto && <DialogoNovedades alCerrar={() => setAbierto(false)} />}
    </section>
  )
}
