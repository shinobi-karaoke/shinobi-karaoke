import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Boton } from '../../componentes/Boton'
import { ControlSegmentado, type OpcionSegmentada } from '../../componentes/ControlSegmentado'
import { useNavegacion, type DatosInicialesAnadir } from '../../navegacion/estado'
import { CabeceraCancion } from '../cancion/CabeceraCancion'
import { PanelArchivo } from './PanelArchivo'
import { leerBorrador, olvidarBorrador } from './borrador'
import { PanelYoutube } from './PanelYoutube'
import { TablaLote } from './lote/TablaLote'
import type { TablaLote as DatosTabla } from './lote/modelo'
import { useFunciones } from '../funciones/useFunciones'
import { ComoSePrepara } from './ComoSePrepara'
import { BUSCAR, PREPARA, TEXTO, TIPO } from './textos'
import { TipoAudio } from './TipoAudio'
import { TratoVideo, type EleccionVideo } from './TratoVideo'
import type { EleccionVoz, UsoVideo } from '@shared/cancion'
import {
  pareceInstrumental,
  type FuenteElegida,
  type PasoAnadir,
  type TipoAudioElegido
} from './eleccion'
import estilos from './anadir.module.css'

export type OrigenAnadir = 'archivo' | 'youtube' | 'buscar'

const ORIGEN_ARCHIVO: OpcionSegmentada<OrigenAnadir> = {
  valor: 'archivo',
  etiqueta: TEXTO.origenArchivo
}
const ORIGEN_YOUTUBE: OpcionSegmentada<OrigenAnadir> = {
  valor: 'youtube',
  etiqueta: TEXTO.origenYoutube
}

const ORIGEN_BUSCAR: OpcionSegmentada<OrigenAnadir> = { valor: 'buscar', etiqueta: BUSCAR.origen }

/** Último origen elegido en la sesión (docs/ux/03: "recuerda la última elección"). */
let origenRecordado: OrigenAnadir = 'archivo'

interface AnadirCancionProps {
  /** Archivo arrastrado sobre la Biblioteca. */
  archivo?: string
  /** Varios archivos o una carpeta arrastrados sobre la Biblioteca (modo lote). */
  archivos?: string[]
  /** Sustituir la fuente de una canción existente conservando sus metadatos. */
  iniciales?: DatosInicialesAnadir
  /** Vuelve de Ajustes con «Cambiar en Ajustes»: recupera lo escrito (spec 03 · F6-N8). */
  restaurar?: boolean
  /** Atajo de la biblioteca vacía: un karaoke de YouTube tal cual, o un instrumental propio. */
  empezar?: 'karaoke' | 'instrumental' | undefined
}

/** Vista 03 en modo "Nueva canción" (y "otra fuente para una canción sin audio"). */
export function AnadirCancion({
  archivo,
  archivos,
  iniciales,
  restaurar,
  empezar
}: AnadirCancionProps) {
  const { ir } = useNavegacion()
  const vista = useRef<HTMLElement>(null)
  const [tabla, setTabla] = useState<DatosTabla | null>(null)
  const [aceptadoYoutube, setAceptadoYoutube] = useState<string | null>(null)
  useEffect(() => {
    if (!tabla?.youtube) return
    void Promise.resolve(window.shinobi.config.obtener()).then(
      (c) => setAceptadoYoutube(c.aviso_youtube_aceptado ?? null),
      () => undefined
    )
  }, [tabla])
  // Un borrador de una vuelta anterior solo vale al volver de Ajustes; en cualquier otra entrada se olvida.
  const borrador = restaurar ? leerBorrador() : null
  useEffect(() => {
    if (!restaurar) olvidarBorrador()
  }, [restaurar])
  // El módulo de YouTube puede estar desactivado en la build (ADR 0003, mitigación 5).
  const [youtube, setYoutube] = useState<boolean | null>(null)
  const [origenElegido, setOrigen] = useState<OrigenAnadir>(
    borrador?.origen ??
      iniciales?.origen ??
      (empezar === 'karaoke' ? 'buscar' : empezar ? 'archivo' : undefined) ??
      (archivo || archivos
        ? 'archivo'
        : iniciales && origenRecordado === 'buscar'
          ? 'youtube'
          : origenRecordado)
  )
  useEffect(() => {
    let activo = true
    window.shinobi.sistema.info().then(
      (i) => activo && setYoutube(i.youtube),
      () => activo && setYoutube(false)
    )
    return () => {
      activo = false
    }
  }, [])
  // Mientras no se sabe si hay YouTube, solo se muestra el panel de Archivo (el de siempre).
  const origen: OrigenAnadir | null = youtube
    ? origenElegido
    : youtube === null && origenElegido !== 'archivo'
      ? null
      : 'archivo'
  // Al sustituir la fuente de una canción se elige un archivo o se pega un enlace.
  const ORIGENES = !youtube
    ? [ORIGEN_ARCHIVO]
    : iniciales
      ? [ORIGEN_ARCHIVO, ORIGEN_YOUTUBE]
      : [ORIGEN_ARCHIVO, ORIGEN_YOUTUBE, ORIGEN_BUSCAR]
  const cambiarOrigen = (o: OrigenAnadir) => {
    origenRecordado = o
    setOrigen(o)
  }
  // Primera pantalla: tipo y fuente. Al sustituir la fuente de una canción no se pregunta el tipo.
  const [tipo, setTipo] = useState<TipoAudioElegido | null>(
    borrador?.tipo ?? (empezar ? 'instrumental' : null)
  )
  const [paso, setPaso] = useState<PasoAnadir>(iniciales || borrador?.tipo ? 'datos' : 'fuente')
  const [elegida, setElegida] = useState<FuenteElegida | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [trato, setTrato] = useState<EleccionVideo>({ guardar: false, talCual: false })
  const { estado: funciones } = useFunciones()
  const [eleccion, setEleccion] = useState<EleccionVoz>({
    idioma: null,
    mezcla: false,
    letra: 'buscar',
    transcribir_si_falta: true,
    sincronizar: true
  })
  // Con «Buscar la letra automáticamente» apagado, buscarla deja de ser lo propuesto (ADR 0025 §4).
  useEffect(() => {
    void Promise.resolve(window.shinobi.config?.obtener?.()).then(
      (c) => c?.preparacion?.automatica === false && setEleccion((e) => ({ ...e, letra: 'pegar' })),
      () => undefined
    )
  }, [])
  const alElegir = useCallback(
    (f: FuenteElegida | null) => {
      setElegida(f)
      setTrato({
        guardar: empezar === 'karaoke',
        talCual: empezar === 'karaoke' || (f !== null && pareceInstrumental(f.nombre))
      })
    },
    [empezar]
  )
  // Al tener fuente (o al volver con «Atrás»), el foco pasa al tipo marcado o al primero.
  const enPrimera = paso === 'fuente'
  const hayFuente = elegida !== null
  useEffect(() => {
    if (!enPrimera || !hayFuente) return
    const tipos = vista.current?.querySelector('[data-tipo-audio]')
    const destino =
      tipos?.querySelector<HTMLElement>('input:checked') ??
      tipos?.querySelector<HTMLElement>('input')
    destino?.focus()
  }, [enPrimera, hayFuente])
  if (tabla) {
    return (
      <TablaLote
        inicial={tabla}
        aceptadoYoutube={aceptadoYoutube}
        instrumental={tipo === 'instrumental'}
      />
    )
  }
  const falta =
    tipo === null && !elegida
      ? TIPO.faltaTodo
      : tipo === null
        ? TIPO.faltaTipo
        : !elegida
          ? origenElegido !== 'archivo'
            ? TIPO.faltaVideo
            : TIPO.faltaArchivo
          : tipo === 'voz' &&
              funciones &&
              !funciones.instaladas.includes('separar') &&
              !funciones.pendientes.includes('separar')
            ? PREPARA.faltaSeparar
            : null
  const video: UsoVideo | undefined =
    !iniciales && elegida?.conVideo && trato.guardar
      ? trato.talCual && tipo === 'instrumental'
        ? 'tal_cual'
        : 'fondo'
      : undefined
  const comunes = {
    paso,
    tipo,
    video,
    ...(funciones && tipo && !iniciales && video !== 'tal_cual'
      ? {
          eleccion,
          prepara: (
            <ComoSePrepara
              tipo={tipo}
              valor={eleccion}
              alCambiar={setEleccion}
              funciones={funciones}
            />
          )
        }
      : {}),
    alElegir,
    alOcupar: setOcupado,
    alAtras: () => setPaso('fuente')
  }
  // Con claves, al elegir la fuente los bloques cambian de orden sin volver a montarse.
  const tarjetasTipo = enPrimera && (
    <TipoAudio key="tipo" valor={tipo} fuente={elegida} alCambiar={setTipo} funciones={funciones} />
  )
  const tratoVideo = enPrimera && elegida?.conVideo && (
    <TratoVideo key="trato" tipo={tipo} fuente={elegida} valor={trato} alCambiar={setTrato} />
  )
  const selector = (!elegida || iniciales) && (enPrimera || ORIGENES.length > 1) && (
    <div key="origenes" className={estilos.origenes}>
      <h2 className="t-subtitulo">{iniciales ? TEXTO.pregunta : TIPO.fuente}</h2>
      {ORIGENES.length > 1 && (
        <ControlSegmentado
          etiqueta={TEXTO.origen}
          opciones={ORIGENES}
          valor={origenElegido}
          onCambio={cambiarOrigen}
        />
      )}
    </div>
  )
  const panel = (
    <Fragment key="panel">
      {origen === 'archivo' && (
        <PanelArchivo
          {...comunes}
          archivoInicial={archivo}
          rutasIniciales={archivos}
          iniciales={iniciales}
          restaurar={restaurar}
          alLote={setTabla}
        />
      )}
      {(origen === 'youtube' || origen === 'buscar') && (
        <PanelYoutube
          key={origen}
          modo={origen === 'buscar' ? 'buscar' : 'enlace'}
          {...comunes}
          iniciales={iniciales}
          restaurar={restaurar}
          alLote={setTabla}
          alUsarArchivo={() => cambiarOrigen('archivo')}
        />
      )}
    </Fragment>
  )
  return (
    <section ref={vista} className={estilos.vista} aria-labelledby="titulo-vista" data-panel-anadir>
      <CabeceraCancion resumen={null} actual="fuente" />
      <h1 id="titulo-vista" className="t-titulo" tabIndex={-1}>
        {TEXTO.titulo}
      </h1>
      {elegida ? [selector, panel, tarjetasTipo, tratoVideo] : [tarjetasTipo, selector, panel]}
      {enPrimera && (
        <div className={estilos.pieTipo}>
          <span id="anadir-falta" role="status" className={estilos.ayuda}>
            {falta}
          </span>
          {!ocupado && (
            <Boton variante="fantasma" onClick={() => ir({ tipo: 'biblioteca' })}>
              {TEXTO.cancelar}
            </Boton>
          )}
          <Boton
            variante="primario"
            disabled={falta !== null}
            aria-describedby="anadir-falta"
            onClick={() => setPaso('datos')}
          >
            {TIPO.siguiente}
          </Boton>
        </div>
      )}
    </section>
  )
}
