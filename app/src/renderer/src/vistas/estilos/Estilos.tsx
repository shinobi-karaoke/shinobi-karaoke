import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, Plus, Redo2, Undo2 } from 'lucide-react'
import { ESPERA_LEGADA } from '@shared/espera'
import { ESTILO_PREDETERMINADO } from '@shared/estilo'
import { AvisoEnLinea } from '../../componentes/AvisoEnLinea'
import { Shuriken } from '../../componentes/Shuriken'
import { Boton } from '../../componentes/Boton'
import { BotonIcono } from '../../componentes/BotonIcono'
import { mostrarToast } from '../../componentes/gestorToasts'
import { Icono } from '../../componentes/Icono'
import { MenuContextual } from '../../componentes/MenuContextual'
import comunes from '../../componentes/componentes.module.css'
import { evaluarContraste } from '../../karaoke/contraste'
import { useMovimientoReducido } from '../../karaoke/useMovimientoReducido'
import { useNavegacion, vistaAjustesDesde } from '../../navegacion/estado'
import { DialogoEliminarTema } from '../../temas/DialogoEliminarTema'
import { DialogoNombreTema, type ModoNombreTema } from '../../temas/DialogoNombreTema'
import { MuestraTema } from '../../temas/MuestraTema'
import { useRecorte } from '../../temas/recorte'
import { TEMA } from '../../temas/textos'
import { ordenarTemas, useCatalogoTemas, type TemaCatalogo } from '../../temas/useCatalogoTemas'
import { AJT } from '../ajustes/textos'
import type { VistaTema } from '../editor/aparienciaVista'
import { aparienciaPropia } from '../editor/estado'
import { crearEjemploPantalla } from '../editor/estilo/ejemploPantalla'
import { partesEnUso } from '../editor/estilo/partesEnUso'
import { useControlEspera, useEjemploEspera } from '../editor/estilo/useEspera'
import { useControlPantalla } from '../editor/estilo/usePantalla'
import { PanelEstilo } from '../editor/PanelEstilo'
import type { ControlTema } from '../editor/SeccionTema'
import { useBorradorTema } from '../editor/useBorradorTema'
import { letraEjemplo, type VocesEjemplo } from './letraEjemplo'
import { PreviaEstilo } from './PreviaEstilo'
import { EST } from './textos'
import { useEdicionTema } from './useEdicionTema'
import estilos from './estilos.module.css'

const nada = (): void => undefined

/** El panel del editor siempre en «editando un tema»: aquí no hay canción que elija otra cosa. */
function vistaDe(tema: TemaCatalogo): VistaTema {
  return {
    estado: 'd3',
    seleccion: { modo: 'tema', temaId: tema.id },
    procedencia: 'cancion',
    temaId: tema.id,
    temaNombre: tema.nombre,
    alHeredar: { procedencia: 'incluido', temaId: null, temaNombre: null },
    tema,
    catalogoCargado: true,
    soloLectura: false,
    catalogoVacio: false,
    bloqueo: null
  }
}

function avisarError(): void {
  mostrarToast({ tipo: 'error', mensaje: TEMA.toastError })
}

/** Vista Estilos (`docs/ux/11-estilos.md`): los temas con una letra de ejemplo, sin abrir una canción. */
export function Estilos({ temaId = null }: { temaId?: string | null }) {
  const { vista, ir, registrarGuardaSalida } = useNavegacion()
  const cat = useCatalogoTemas()
  const { catalogo, soloLectura, recargar } = cat
  const temas = useMemo(() => ordenarTemas(catalogo?.temas ?? []), [catalogo])
  const [elegido, setElegido] = useState<string | null>(temaId)
  const tema =
    temas.find((t) => t.id === elegido) ??
    temas.find((t) => t.id === catalogo?.predeterminado) ??
    temas[0] ??
    null
  const recorte = useRecorte(temas, [tema?.id, catalogo?.predeterminado])
  const edicion = useEdicionTema(tema)
  const { borrador, despachar, deshacer, rehacer } = edicion
  const [voces, setVoces] = useState<VocesEjemplo>('uno')
  const [nombre, setNombre] = useState<ModoNombreTema | null>(null)
  const [eliminar, setEliminar] = useState<TemaCatalogo | null>(null)
  const [anuncio, setAnuncio] = useState('')
  const titulo = useRef<HTMLHeadingElement>(null)
  const alTitulo = (): void => titulo.current?.focus()

  const bd = useBorradorTema({
    borrador,
    despachar,
    anunciar: setAnuncio,
    refrescarResumen: recargar,
    alFoco: alTitulo,
    alGuardarNuevo: () => setNombre('nuevo'),
    incluidaEsta: false
  })
  const { pedirSalida, modificado } = bd
  useEffect(
    () => registrarGuardaSalida?.(() => pedirSalida()),
    [registrarGuardaSalida, pedirSalida]
  )

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.altKey || !(e.ctrlKey || e.metaKey)) return
      if (document.querySelector('[role="dialog"]')) return
      const tecla = e.key.toLowerCase()
      if (tecla === 'z' && !e.shiftKey) deshacer()
      else if (tecla === 'y' || (tecla === 'z' && e.shiftKey)) rehacer()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [deshacer, rehacer])

  const letra = useMemo(() => letraEjemplo(voces), [voces])
  const estilo = borrador?.estilo ?? ESTILO_PREDETERMINADO
  const movimientoReducido = useMovimientoReducido()
  const comun = { letra, seleccion: null, sonando: false, pausar: nada, anunciar: setAnuncio }
  const ejemploEspera = useEjemploEspera({ ...comun, espera: estilo.espera ?? ESPERA_LEGADA })
  const ejemploPantalla = useEjemploEspera({
    ...comun,
    espera: estilo.espera ?? ESPERA_LEGADA,
    crear: crearEjemploPantalla
  })
  const vistaTema = vistaDe(tema ?? ({ id: '', nombre: '' } as TemaCatalogo))
  const control = {
    vista: vistaTema,
    apariencia: aparienciaPropia(estilo),
    estilo,
    despachar,
    anunciar: setAnuncio
  }
  const espera = useControlEspera({
    ...control,
    ejemploActivo: ejemploEspera.ejemplo !== null,
    alternarEjemplo: () => {
      if (ejemploPantalla.ejemplo) ejemploPantalla.alternar()
      ejemploEspera.alternar()
    }
  })
  const pantalla = useControlPantalla({
    ...control,
    ejemploActivo: ejemploPantalla.ejemplo !== null,
    alternarEjemplo: () => {
      if (ejemploEspera.ejemplo) ejemploEspera.alternar()
      ejemploPantalla.alternar()
    },
    sonando: false,
    movimientoReducido
  })
  const contraste = useMemo(() => evaluarContraste(estilo, partesEnUso(letra)), [estilo, letra])

  const guardarNuevo = (): void => setNombre('nuevo')
  const controlTema: ControlTema = {
    vista: vistaTema,
    ofrecibles: cat.ofrecibles,
    predeterminadoId: catalogo?.predeterminado ?? null,
    grupo: { album: null, artista: null },
    usos: tema?.usos.total ?? 0,
    nombreBorrador: borrador?.nombre ?? null,
    borradorModificado: modificado,
    nuevoCreado: null,
    foco: null,
    acciones: {
      elegir: nada,
      heredar: nada,
      personalizar: nada,
      pasarADefinidos: nada,
      editar: nada,
      guardarEn: bd.guardarEn,
      descartar: bd.descartar,
      guardarNuevo,
      guardarEnTema: nada,
      usarNuevo: nada,
      cerrarNuevoCreado: nada,
      renombrar: nada,
      duplicar: nada,
      temaDelAlbum: nada,
      temaDelArtista: nada,
      administrar: nada,
      eliminar: nada
    }
  }

  /** Con cambios sin guardar pregunta antes; si se descartan o se guardan, sigue. */
  async function siSePuedeSalir(accion: () => void): Promise<void> {
    if (!(await pedirSalida())) return
    despachar({ tipo: 'salir_borrador' })
    accion()
  }

  async function confirmarNombre(texto: string): Promise<void> {
    if (nombre === 'renombrar') {
      if (!tema) return
      const r = await window.shinobi.temas.renombrar({
        temaId: tema.id,
        revisionTema: tema.revision,
        nombre: texto
      })
      await recargar()
      mostrarToast({ tipo: 'exito', mensaje: TEMA.toastRenombrado(r.nombre) })
    } else {
      const r =
        nombre === 'duplicar' && tema
          ? await window.shinobi.temas.duplicar({ temaId: tema.id, nombre: texto })
          : await window.shinobi.temas.crear({
              nombre: texto,
              estilo: modificado ? estilo : ESTILO_PREDETERMINADO
            })
      await recargar()
      despachar({ tipo: 'salir_borrador' })
      setElegido(r.id)
      mostrarToast({ tipo: 'exito', mensaje: TEMA.toastCreado(r.nombre) })
    }
    setNombre(null)
    alTitulo()
  }

  const botonNuevo = (
    <Boton
      variante={temas.length === 0 ? 'primario' : 'secundario'}
      noDisponible={soloLectura ? TEMA.soloLectura : undefined}
      onClick={() => void siSePuedeSalir(() => setNombre('nuevo'))}
    >
      <Icono icono={Plus} tamano={16} />
      {EST.nuevo}
    </Boton>
  )
  const motivoMenu = modificado ? EST.pendiente : undefined

  let cuerpo
  if (cat.cargando) cuerpo = <p role="status">{EST.cargando}</p>
  else if (!catalogo) {
    cuerpo = (
      <AvisoEnLinea
        tipo="error"
        accion={<Boton onClick={() => void recargar()}>{TEMA.reintentar}</Boton>}
      >
        {AJT.errorCarga}
      </AvisoEnLinea>
    )
  } else if (!tema) {
    cuerpo = (
      <div className={estilos.vacio}>
        <Shuriken size={64} className={estilos.vacioIcono} />
        <p>{EST.vacio}</p>
        {soloLectura && <AvisoEnLinea tipo="aviso">{TEMA.soloLectura}</AvisoEnLinea>}
        {botonNuevo}
      </div>
    )
  } else {
    cuerpo = (
      <div className={estilos.columnas}>
        <section className={estilos.lista} aria-labelledby="est-lista">
          <div className={estilos.listaCabecera}>
            <h2 id="est-lista" className="t-subtitulo">
              {EST.lista}
            </h2>
            {botonNuevo}
          </div>
          {/* eslint-disable-next-line jsx-a11y/no-redundant-roles -- Safari quita la semántica con list-style none */}
          <ul role="list">
            {recorte.visibles.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className={estilos.tema}
                  aria-current={t.id === tema.id ? 'true' : undefined}
                  onClick={() => {
                    if (t.id !== tema.id) void siSePuedeSalir(() => setElegido(t.id))
                  }}
                >
                  <MuestraTema estilo={t.id === tema.id ? estilo : t.estilo} />
                  <span className={estilos.temaTextos}>
                    <span className={estilos.temaNombre}>{t.nombre}</span>
                    <span className={estilos.temaDetalle}>
                      {t.id === catalogo.predeterminado && `${AJT.etiquetaPredet} · `}
                      {AJT.usos(t.usos.total)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {recorte.recortable && (
            <Boton
              variante="fantasma"
              aria-expanded={recorte.todos}
              onClick={() => recorte.setTodos(!recorte.todos)}
            >
              {recorte.todos ? TEMA.verMenos : TEMA.verTodos(temas.length)}
            </Boton>
          )}
        </section>
        <PreviaEstilo
          estilo={estilo}
          letra={letra}
          voces={voces}
          alCambiarVoces={setVoces}
          ejemplo={ejemploPantalla.ejemplo ? ejemploPantalla : ejemploEspera}
        />
        <section className={estilos.panel} aria-labelledby="est-tema">
          <div className={estilos.panelCabecera}>
            <div>
              <h2 id="est-tema" ref={titulo} tabIndex={-1} className="t-subtitulo">
                {tema.nombre}
              </h2>
              <p className={estilos.temaDetalle}>{TEMA.usos(tema.usos.total)}</p>
            </div>
            {!soloLectura && !tema.enBorrado && (
              <MenuContextual
                etiqueta={AJT.menu.etiqueta(tema.nombre)}
                items={[
                  {
                    id: 'renombrar',
                    etiqueta: AJT.menu.renombrar,
                    noDisponible: motivoMenu,
                    alSeleccionar: () => setNombre('renombrar')
                  },
                  {
                    id: 'duplicar',
                    etiqueta: AJT.menu.duplicar,
                    noDisponible: motivoMenu,
                    alSeleccionar: () => setNombre('duplicar')
                  },
                  {
                    id: 'eliminar',
                    etiqueta: AJT.menu.eliminar,
                    destructivo: true,
                    separadorAntes: true,
                    noDisponible: motivoMenu,
                    alSeleccionar: () => setEliminar(tema)
                  }
                ]}
              />
            )}
          </div>
          {soloLectura ? (
            <AvisoEnLinea tipo="aviso">{TEMA.soloLectura}</AvisoEnLinea>
          ) : tema.enBorrado ? (
            <AvisoEnLinea
              tipo="aviso"
              accion={
                <Boton onClick={() => ir(vistaAjustesDesde(vista, 'temas'))}>{EST.ajustes}</Boton>
              }
            >
              {TEMA.borradoPendiente}
            </AvisoEnLinea>
          ) : (
            <div className={estilos.panelCuerpo}>
              <PanelEstilo
                key={tema.id}
                estilo={estilo}
                contraste={contraste}
                inactivo={false}
                alCambiar={(nuevo, clave, agruparGesto) =>
                  despachar({
                    tipo: 'estilo_borrador',
                    estilo: nuevo,
                    clave,
                    ahora: Date.now(),
                    agruparGesto
                  })
                }
                tema={controlTema}
                sinCancion={{ sinCambios: EST.sinCambios }}
                espera={espera}
                pantalla={pantalla}
                letra={letra}
              />
            </div>
          )}
        </section>
      </div>
    )
  }

  return (
    <section className={estilos.vista} aria-labelledby="titulo-vista">
      <header className={estilos.cabecera}>
        <Boton variante="fantasma" onClick={() => ir({ tipo: 'biblioteca' })}>
          <Icono icono={ChevronLeft} tamano={16} />
          {EST.volver}
        </Boton>
        <div>
          <h1 id="titulo-vista" className="t-titulo" tabIndex={-1}>
            {EST.titulo}
          </h1>
          <p className={estilos.temaDetalle}>{EST.intro}</p>
        </div>
        {tema && !soloLectura && (
          <div className={estilos.historial}>
            <BotonIcono
              icono={Undo2}
              etiqueta={EST.deshacer}
              disabled={!edicion.puedeDeshacer}
              onClick={deshacer}
            />
            <BotonIcono
              icono={Redo2}
              etiqueta={EST.rehacer}
              disabled={!edicion.puedeRehacer}
              onClick={rehacer}
            />
          </div>
        )}
      </header>
      {cuerpo}
      <p role="status" className={comunes.soloLector}>
        {anuncio}
      </p>
      {bd.dialogos}
      <DialogoNombreTema
        abierto={nombre !== null}
        modo={nombre ?? 'nuevo'}
        propuesta={
          nombre === 'renombrar'
            ? (tema?.nombre ?? '')
            : nombre === 'duplicar' || modificado
              ? TEMA.nombre.copia(tema?.nombre ?? '')
              : EST.nuevoPropuesta
        }
        existentes={temas}
        excluirId={nombre === 'renombrar' ? tema?.id : undefined}
        ayuda={
          nombre === 'duplicar'
            ? TEMA.nombre.ayudaDuplicar(tema?.nombre ?? '')
            : nombre === 'nuevo'
              ? modificado
                ? TEMA.nombre.ayudaNuevoTema(tema?.nombre ?? '')
                : EST.nuevoAyuda
              : undefined
        }
        onCancelar={() => setNombre(null)}
        onConfirmar={confirmarNombre}
        onError={avisarError}
      />
      {eliminar && (
        <DialogoEliminarTema
          abierto
          temaId={eliminar.id}
          temaNombre={eliminar.nombre}
          onCancelar={() => setEliminar(null)}
          onEliminado={(_r, convertidas) => {
            setEliminar(null)
            setElegido(null)
            void recargar().then(alTitulo)
            mostrarToast({
              tipo: 'exito',
              mensaje: TEMA.toastEliminado(eliminar.nombre, convertidas)
            })
          }}
          onBorradoCancelado={(k) => {
            setEliminar(null)
            void recargar()
            mostrarToast({ tipo: 'info', mensaje: TEMA.toastBorradoCancelado(eliminar.nombre, k) })
          }}
          onError={avisarError}
        />
      )}
    </section>
  )
}
