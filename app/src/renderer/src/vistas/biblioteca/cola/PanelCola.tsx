import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Maximize, Minimize, MonitorUp, Smartphone, X } from 'lucide-react'
import { ANCHO_COLA } from '@shared/config'
import type { ResumenCancionIpc } from '@shared/ipc'
import { Boton } from '../../../componentes/Boton'
import { Dialogo } from '../../../componentes/Dialogo'
import { Divisor } from '../../../componentes/Divisor'
import { Icono } from '../../../componentes/Icono'
import { MenuContextual, type ItemMenu } from '../../../componentes/MenuContextual'
import { ATRIBUTO_BOTON_COLA, ATRIBUTO_PANEL_COLA } from '../../../sesion/foco'
import { useSesion } from '../../../sesion/ProveedorSesion'
import { COLA, MANDO, SES } from '../../../sesion/textos'
import { SelectorSalidaKaraoke } from '../../../salidaAudio/SelectorSalida'
import { ORG } from '../../../sala/textos'
import { useSala } from '../../../sala/useSala'
import { interrumpidaDe } from '../sesion/empieza'
import { BannersRecuperacion } from './BannersRecuperacion'
import { BloqueActiva } from './BloqueActiva'
import { ATRIBUTO_ABRIR_PANEL } from './DialogoCierreSesion'
import { MandoMusica } from './MandoMusica'
import { BotonQr } from './BotonQr'
import { DialogoSala } from './DialogoSala'
import { ListaPendientes } from './ListaPendientes'
import estilos from './panelCola.module.css'
import { enfocarCuando } from './tiempo'
import { acotarAncho, useAnchoCola } from './useAnchoCola'

export const ID_PANEL_COLA = 'panel-cola'

const sinAccion = (): void => undefined

/** Panel «Cola de reproducción» (spec 02, fase 4): P1–P6, controles de la sesión y recuperación. */
export function PanelCola({ canciones }: { canciones: readonly ResumenCancionIpc[] }) {
  const { estado, haySesion, pantallas, acciones, cerrarPanel, abrirDialogoPantallas } = useSesion()
  const raiz = useRef<HTMLElement>(null)
  const focoDentro = useRef(false)
  const [eliminando, setEliminando] = useState(false)
  const sala = useSala()
  const medida = useAnchoCola()
  const [salaAbierta, setSalaAbierta] = useState(false)
  const sesion = estado?.sesion ?? null
  const wayland = pantallas?.colocacion === 'sistema'
  const esperandoCierre = sesion?.cierrePendiente?.origen === 'secundaria'
  const inactivo = esperandoCierre ? SES.cierre.esperando : undefined

  // El foco nunca se queda en `body` cuando cambia el bloque de la activa: si estaba dentro del
  // panel, pasa al primer control del bloque nuevo.
  const clave = `${sesion?.fase ?? 'sin'}|${sesion?.error ? 'e' : ''}|${sesion?.transicion ? 't' : ''}|${estado?.activa?.entradaId ?? ''}`
  useEffect(() => {
    const a = document.activeElement
    if (!focoDentro.current || (a && a !== document.body)) return
    const destino =
      raiz.current?.querySelector<HTMLElement>('[data-bloque-activa] button') ??
      raiz.current?.querySelector<HTMLElement>('h2')
    destino?.focus()
  }, [clave])

  const ocultar = () => {
    cerrarPanel()
    enfocarCuando(`[${ATRIBUTO_BOTON_COLA}]`)
  }

  const cerrarReproductor = () => {
    void acciones
      .solicitarCierre()
      .then((e) => {
        // Sin pendientes se cierra al momento (sin diálogo): el foco va a «Abrir en otra pantalla…».
        if ('sesion' in e && e.sesion === null) enfocarCuando(`[${ATRIBUTO_ABRIR_PANEL}]`)
      })
      .catch(sinAccion)
  }

  const numPantalla = sesion?.pantalla
    ? (pantallas?.pantallas.findIndex((p) => p.id === sesion.pantalla?.id) ?? -1) + 1
    : 0
  const itemsMenu: ItemMenu[] = [
    { id: 'mostrar', etiqueta: SES.mostrar, alSeleccionar: () => void acciones.mostrar() },
    ...(wayland
      ? []
      : [
          {
            id: 'cambiar',
            etiqueta: SES.cambiar,
            alSeleccionar: () => abrirDialogoPantallas({ inicio: 'mover' })
          }
        ])
  ]

  return (
    <aside
      ref={raiz}
      id={ID_PANEL_COLA}
      className={estilos.panel}
      aria-label={COLA.titulo}
      style={{ '--ancho-cola': `${medida.ancho}px` } as CSSProperties}
      {...{ [ATRIBUTO_PANEL_COLA]: '' }}
      onFocus={() => {
        focoDentro.current = true
      }}
      onBlur={(e) => {
        if (e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget)) {
          focoDentro.current = false
        }
      }}
    >
      <Divisor
        nombre="cola"
        orientacion="vertical"
        controla={ID_PANEL_COLA}
        className={estilos.estirar}
        etiqueta={MANDO.ancho}
        tooltip={MANDO.anchoAyuda}
        valor={medida.ancho}
        min={ANCHO_COLA.min}
        max={medida.max}
        minimizado={false}
        textoValor={`${medida.ancho} px`}
        alTecla={(tecla) => {
          const valor = {
            ArrowLeft: medida.ancho + 24,
            ArrowRight: medida.ancho - 24,
            Home: ANCHO_COLA.min,
            End: medida.max
          }[tecla]
          return valor === undefined ? null : { tipo: 'tamano', valor: acotarAncho(valor) }
        }}
        alArrastre={(inicio, delta) => acotarAncho(inicio - delta)}
        alCambiar={(valor, origen) =>
          origen === 'teclado' ? medida.guardar(valor) : medida.cambiar(valor)
        }
        alConfirmar={medida.guardar}
        alRestablecer={() => medida.guardar(null)}
      />
      <div className={estilos.cuerpoPanel}>
        <div className={estilos.cabeceraPanel}>
          <h2 className="t-subtitulo" tabIndex={-1}>
            {COLA.titulo}
          </h2>
          <Boton variante="fantasma" onClick={ocultar}>
            {COLA.ocultar}
          </Boton>
        </div>

        <Boton onClick={() => setSalaAbierta(true)}>
          <Icono icono={Smartphone} tamano={16} />
          {!sala.estado
            ? ORG.boton
            : sala.estado.peticiones.length > 0
              ? ORG.botonPeticiones(sala.estado.peticiones.length)
              : ORG.botonAbierta(sala.estado.invitados.length)}
        </Boton>
        {haySesion && sala.estado?.acepta && <BotonQr />}
        <MandoMusica canciones={canciones} />
        <SelectorSalidaKaraoke />
        {salaAbierta && <DialogoSala sala={sala} alCerrar={() => setSalaAbierta(false)} />}

        {haySesion && sesion && (
          <>
            <p className={`t-pequeno ${estilos.estadoPantalla}`}>
              <span>
                <span className={estilos.punto} aria-hidden="true" />
                {sesion.pantalla
                  ? numPantalla > 0
                    ? COLA.pantalla(numPantalla, sesion.pantalla.etiqueta || null)
                    : sesion.pantalla.etiqueta
                  : SES.pantallaDesconocida}
              </span>
              {sesion.pantalla && (
                <span>{sesion.pantallaCompleta ? COLA.modo.completa : COLA.modo.ventana}</span>
              )}
            </p>
            <BannersRecuperacion />
            <div className={estilos.controles}>
              {!wayland && (
                <Boton
                  noDisponible={inactivo}
                  onClick={() =>
                    void acciones.fijarPantallaCompleta(!sesion.pantallaCompleta).catch(sinAccion)
                  }
                >
                  <Icono icono={sesion.pantallaCompleta ? Minimize : Maximize} tamano={16} />
                  {sesion.pantallaCompleta ? SES.ventana.ventana : SES.ventana.completa}
                </Boton>
              )}
              <MenuContextual etiqueta={SES.menu} items={itemsMenu} />
              <Boton noDisponible={inactivo} onClick={cerrarReproductor}>
                <Icono icono={X} tamano={16} />
                {SES.cerrar}
              </Boton>
            </div>
            {wayland && <p className={`t-pequeno ${estilos.nota}`}>{SES.wayland}</p>}
            {esperandoCierre && (
              <p role="status" className={estilos.nota}>
                {SES.cierre.esperando}
              </p>
            )}
            <section className={estilos.seccion}>
              <h3 className="t-pequeno">{COLA.activa}</h3>
              <BloqueActiva canciones={canciones} />
            </section>
            <ListaPendientes
              etiquetarSiguiente={sesion.fase === 'transicion' || sesion.fase === 'espera'}
              duracionDe={(id) => canciones.find((c) => c.id === id)?.duracionMs ?? null}
              lineasSinSincronizarDe={(id) => {
                const c = canciones.find((x) => x.id === id)
                return c && c.incompleta && c.lineasSinSincronizar > 0
                  ? c.lineasSinSincronizar
                  : null
              }}
            />
          </>
        )}

        {!haySesion && (
          <>
            <div className={estilos.sinSesion}>
              <BannersRecuperacion />
              <p className="t-cuerpo-fuerte">{COLA.cerrado}</p>
              <div className={estilos.acciones}>
                <Boton
                  variante="primario"
                  {...{ [ATRIBUTO_ABRIR_PANEL]: '' }}
                  onClick={() =>
                    abrirDialogoPantallas({ inicio: estado?.contexto ? 'reanudar' : 'cola' })
                  }
                >
                  <Icono icono={MonitorUp} tamano={16} />
                  {SES.abrir}
                </Boton>
                {estado && (estado.pendientes.length > 0 || estado.contexto) && (
                  <Boton onClick={() => setEliminando(true)}>{COLA.eliminar}</Boton>
                )}
              </div>
            </div>
            {estado?.contexto && (
              <section className={estilos.seccion}>
                <h3 className="t-pequeno">{COLA.ultima}</h3>
                <div className={estilos.bloque}>
                  <p className="t-cuerpo-fuerte">
                    {estado.contexto.entrada.titulo} — {estado.contexto.entrada.artista}
                  </p>
                  <p className={estilos.nota}>
                    {estado.contexto.terminada || estado.contexto.posicionMs === null
                      ? COLA.ultimaTerminada
                      : COLA.ultimaInterrumpida(estado.contexto.posicionMs)}
                  </p>
                </div>
              </section>
            )}
            <ListaPendientes
              duracionDe={(id) => canciones.find((c) => c.id === id)?.duracionMs ?? null}
              lineasSinSincronizarDe={(id) => {
                const c = canciones.find((x) => x.id === id)
                return c && c.incompleta && c.lineasSinSincronizar > 0
                  ? c.lineasSinSincronizar
                  : null
              }}
            />
          </>
        )}

        {eliminando && estado && (
          <Dialogo
            abierto
            titulo={COLA.dialogoEliminar.titulo}
            ancho="30rem"
            onCancelar={() => setEliminando(false)}
            enfoqueInicial="[data-cancelar]"
            acciones={
              <>
                <Boton data-cancelar onClick={() => setEliminando(false)}>
                  {COLA.dialogoEliminar.cancelar}
                </Boton>
                <Boton
                  variante="destructivo"
                  onClick={() => {
                    setEliminando(false)
                    void acciones.cola.vaciar(true).catch(sinAccion)
                    enfocarCuando(`[${ATRIBUTO_ABRIR_PANEL}]`)
                  }}
                >
                  {COLA.dialogoEliminar.eliminar}
                </Boton>
              </>
            }
          >
            <p>{COLA.dialogoEliminar.cuerpo(estado.pendientes.length, interrumpidaDe(estado))}</p>
          </Dialogo>
        )}
      </div>
    </aside>
  )
}
