import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { OSCURECER_MAX, ZOOM_FONDO_MAX, type Estilo } from '@shared/estilo'
import type { OperacionTema, ResumenCancionIpc } from '@shared/ipc'
import { AvisoEnLinea } from '../../componentes/AvisoEnLinea'
import { Boton } from '../../componentes/Boton'
import { CampoTexto } from '../../componentes/Campos'
import { Deslizador } from '../../componentes/Deslizador'
import { Dialogo } from '../../componentes/Dialogo'
import { mostrarToast } from '../../componentes/gestorToasts'
import { SelectorColor } from '../../componentes/SelectorColor'
import { SUGERIDOS_LETRA } from '../../karaoke/colores'
import { PantallaLetra } from '../../karaoke/PantallaLetra'
import { nombreRepetido, proponerNombre } from '../../temas/DialogoNombreTema'
import { TEMA } from '../../temas/textos'
import { useCatalogoTemas } from '../../temas/useCatalogoTemas'
import { DURACION_LETRA_EJEMPLO_MS, letraEjemplo } from '../estilos/letraEjemplo'
import { aJpeg, mover } from './componer'
import { leerDeUrl, leerImagen, urlDePortada } from './imagen'
import {
  ALTO_FONDO,
  ANCHO_FONDO,
  barridoPara,
  contrasteDe,
  estiloDePortada,
  muestrear,
  oscurecerPara,
  pintarFondo,
  RATIO_MINIMO,
  type Encuadre,
  type Tintas
} from './temaPortada'
import { POR } from './textos'
import { TPOR } from './textosTema'
import estilos from './portada.module.css'

/** Lienzo de la vista previa: la mitad del que se guarda, para que arrastrar vaya fluido. */
const ANCHO_PREVIA = ANCHO_FONDO / 2
const ALTO_PREVIA = ALTO_FONDO / 2
const PASO_TECLA = 24
/** Instante de la letra de ejemplo que se enseña: una línea a medio cantar. */
const INSTANTE_MS = 5400
const LETRA_EJEMPLO = letraEjemplo('uno')
const MAX_NOMBRE = 60

type Destino = 'disco' | 'cancion' | 'nada'
interface Diseno {
  imagen: HTMLCanvasElement
  parejas: Tintas[]
  tranquilo: Encuadre
  encuadre: Encuadre
  tintas: Tintas
  /** `null`: lo que propone la app para esas tintas. */
  oscurecer: number | null
  barrido: string | null
}

/** «Crear tema con la portada» (spec 11): se ve con la letra encima antes de guardar nada. */
export function DialogoTemaPortada({
  resumen,
  alCerrar
}: {
  resumen: ResumenCancionIpc
  alCerrar(): void
}) {
  const { id, portada, miniatura } = resumen
  const album = resumen.album?.trim() ?? ''
  const conDisco = album !== '' && resumen.artista.trim() !== ''
  const origen = portada ? urlDePortada(portada.original) : miniatura
  const { catalogo, soloLectura } = useCatalogoTemas()
  const existentes = useMemo(() => catalogo?.temas ?? [], [catalogo])
  const [diseno, setDiseno] = useState<Diseno | null>(null)
  const [leyendo, setLeyendo] = useState(origen !== null)
  const [base, setBase] = useState<Estilo | null>(null)
  const [nombre, setNombre] = useState<string | null>(null)
  const [destino, setDestino] = useState<Destino>(conDisco ? 'disco' : 'cancion')
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mesa = useRef<HTMLCanvasElement>(null)
  const archivo = useRef<HTMLInputElement>(null)
  const punto = useRef<{ x: number; y: number } | null>(null)

  const abrir = async (leer: () => Promise<HTMLCanvasElement>): Promise<void> => {
    setLeyendo(true)
    setError(null)
    try {
      const imagen = await leer()
      const { parejas, encuadre } = muestrear(imagen)
      setDiseno({
        imagen,
        parejas,
        tranquilo: encuadre,
        encuadre,
        tintas: parejas[0]!,
        oscurecer: null,
        barrido: null
      })
    } catch {
      setError(POR.errorLeer)
    }
    setLeyendo(false)
  }
  useEffect(() => {
    // `abrir` solo cambia el estado tras leer la imagen («leyendo» ya es el estado inicial).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (origen) void abrir(() => leerDeUrl(origen))
    window.shinobi.biblioteca.obtener(id).then(
      (c) => setBase(c?.estilo ?? null),
      () => undefined
    )
    // Solo al abrir: después manda lo que se elija aquí.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const imagen = diseno?.imagen
  const encuadre = diseno?.encuadre
  const tintas = diseno?.tintas
  useEffect(() => {
    if (!imagen || !encuadre || !tintas) return
    // Un pintado por fotograma aunque lleguen muchos movimientos del ratón.
    const f = requestAnimationFrame(() => {
      if (mesa.current) pintarFondo(mesa.current, imagen, encuadre, tintas)
    })
    return () => cancelAnimationFrame(f)
  }, [imagen, encuadre, tintas])

  const cambiar = (c: Partial<Diseno>): void => setDiseno((d) => d && { ...d, ...c })
  const acercar = (f: (z: number) => number): void =>
    setDiseno(
      (d) =>
        d && {
          ...d,
          encuadre: {
            ...d.encuadre,
            zoom: Math.min(ZOOM_FONDO_MAX, Math.max(1, f(d.encuadre.zoom)))
          }
        }
    )
  const desplazar = (dx: number, dy: number): void =>
    setDiseno((d) => {
      if (!d) return d
      const v = { x: 0, y: 0, ancho: ANCHO_PREVIA, alto: ALTO_PREVIA }
      const { x, y } = mover(
        d.imagen,
        v,
        { ...d.encuadre, formato: 'panoramica', fondo: 'difuminado' },
        dx,
        dy
      )
      return { ...d, encuadre: { ...d.encuadre, x, y } }
    })

  const hayDiseno = diseno !== null
  useEffect(() => {
    const l = mesa.current
    if (!l) return
    const rueda = (e: WheelEvent): void => {
      e.preventDefault()
      acercar((z) => z * (e.deltaY < 0 ? 1.08 : 1 / 1.08))
    }
    l.addEventListener('wheel', rueda, { passive: false })
    return () => l.removeEventListener('wheel', rueda)
  }, [hayDiseno])

  const alArrastrar = (e: PointerEvent<HTMLCanvasElement>): void => {
    const p = punto.current
    if (!p) return
    const escala = ANCHO_PREVIA / e.currentTarget.getBoundingClientRect().width
    desplazar((e.clientX - p.x) * escala, (e.clientY - p.y) * escala)
    punto.current = { x: e.clientX, y: e.clientY }
  }
  const alTeclear = (e: KeyboardEvent): void => {
    const d = {
      ArrowLeft: [PASO_TECLA, 0],
      ArrowRight: [-PASO_TECLA, 0],
      ArrowUp: [0, PASO_TECLA],
      ArrowDown: [0, -PASO_TECLA]
    }[e.key]
    if (d) desplazar(d[0]!, d[1]!)
    else if (e.key === '+') acercar((z) => z + 0.1)
    else if (e.key === '-') acercar((z) => z - 0.1)
    else return
    e.preventDefault()
  }

  const oscurecer = diseno ? (diseno.oscurecer ?? oscurecerPara(diseno.tintas)) : 0
  const barrido = diseno ? (diseno.barrido ?? barridoPara(diseno.tintas, oscurecer)) : '#FFD400'
  const contraste = diseno
    ? Math.min(
        contrasteDe('#FFFFFF', diseno.tintas, oscurecer),
        contrasteDe(barrido, diseno.tintas, oscurecer)
      )
    : 0
  // Hacia abajo: 4,46 no es 4,5.
  const cifra = (Math.floor(contraste * 10) / 10).toLocaleString('es')
  const propuesta = proponerNombre(
    (album || resumen.titulo.trim() || TPOR.titulo).slice(0, MAX_NOMBRE - 3).trim(),
    existentes
  )
  const texto = nombre ?? propuesta
  const errorNombre = nombreRepetido(texto, existentes) ? TEMA.nombre.repetido : undefined
  const estilo = useMemo(
    () =>
      diseno && {
        ...estiloDePortada(base, { id: '0'.repeat(64) }, diseno.tintas, oscurecer, barrido),
        // La imagen la pone el lienzo de debajo.
        fondo_medio: undefined
      },
    [base, diseno, oscurecer, barrido]
  )

  const crear = async (): Promise<void> => {
    if (!diseno || creando || errorNombre || texto.trim() === '') return
    setCreando(true)
    setError(null)
    let tema: { id: string; nombre: string }
    try {
      const final = document.createElement('canvas')
      final.width = ANCHO_FONDO
      final.height = ALTO_FONDO
      pintarFondo(final, diseno.imagen, diseno.encuadre, diseno.tintas)
      const medio = await window.shinobi.fondos.guardarImagen(await aJpeg(final, 0.9))
      tema = await window.shinobi.temas.crear({
        nombre: texto,
        estilo: estiloDePortada(base, medio, diseno.tintas, oscurecer, barrido)
      })
    } catch (e) {
      const repetido = (e as { codigo?: string } | null)?.codigo === 'TEMA_NOMBRE_DUPLICADO'
      setError(repetido ? TEMA.nombre.repetido : TPOR.errorCrear)
      setCreando(false)
      return
    }
    try {
      let puestas = 0
      if (destino !== 'nada') {
        const op: OperacionTema =
          destino === 'disco'
            ? {
                tipo: 'asignarGrupo',
                nivel: 'album',
                artista: resumen.artista,
                album,
                temaId: tema.id
              }
            : { tipo: 'aplicar', cancionIds: [id], seleccion: { modo: 'tema', temaId: tema.id } }
        const impacto = await window.shinobi.temas.previsualizar(op)
        const r = await window.shinobi.temas.ejecutar(op, impacto.ficha)
        if (r.canciones.some((c) => c.estado === 'error')) throw new Error('sin aplicar')
        puestas = impacto.afectadas.length
      }
      mostrarToast({ tipo: 'exito', mensaje: TPOR.hecho(tema.nombre, puestas) })
    } catch {
      mostrarToast({ tipo: 'error', mensaje: TPOR.errorAplicar(tema.nombre) })
    }
    alCerrar()
  }

  const destinos: [Destino, string][] = [
    ...(conDisco ? [['disco', TPOR.disco(album)] as [Destino, string]] : []),
    ['cancion', TPOR.cancion],
    ['nada', TPOR.nada]
  ]
  return (
    <Dialogo
      abierto
      titulo={TPOR.titulo}
      ancho="44rem"
      onCancelar={() => !creando && alCerrar()}
      acciones={
        <>
          <Boton onClick={alCerrar} disabled={creando}>
            {POR.cancelar}
          </Boton>
          <Boton
            variante="primario"
            disabled={!diseno || soloLectura || errorNombre !== undefined || texto.trim() === ''}
            cargando={creando}
            textoCargando={TPOR.creando}
            onClick={() => void crear()}
          >
            {TPOR.crear}
          </Boton>
        </>
      }
    >
      <div className={estilos.cuerpo}>
        {soloLectura && <AvisoEnLinea tipo="aviso">{TEMA.soloLectura}</AvisoEnLinea>}
        {error && <AvisoEnLinea tipo="error">{error}</AvisoEnLinea>}
        {!diseno && !leyendo && <p className={estilos.nota}>{TPOR.sinImagen}</p>}
        {diseno && estilo && (
          <>
            <div className={estilos.previaTema}>
              {/* Lienzo que se maneja con ratón y teclado, como un editor de imagen. */}
              <canvas
                ref={mesa}
                role="application" // eslint-disable-line jsx-a11y/no-interactive-element-to-noninteractive-role
                aria-label={TPOR.mesa}
                tabIndex={0}
                width={ANCHO_PREVIA}
                height={ALTO_PREVIA}
                className={estilos.mesa}
                style={{ filter: `brightness(${String(1 - oscurecer)})` }}
                onKeyDown={alTeclear}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  punto.current = { x: e.clientX, y: e.clientY }
                }}
                onPointerMove={alArrastrar}
                onPointerUp={() => (punto.current = null)}
                onPointerCancel={() => (punto.current = null)}
              />
              <div className={estilos.letraEncima}>
                <PantallaLetra
                  className={estilos.sinFondo}
                  letra={LETRA_EJEMPLO}
                  estilo={estilo}
                  vistaPrevia
                  duracionMs={DURACION_LETRA_EJEMPLO_MS}
                  titulo=""
                  artista=""
                  reproduciendo={false}
                  tiempoFijoMs={INSTANTE_MS}
                />
              </div>
            </div>
            <p className={estilos.nota}>{TPOR.ayuda}</p>
            <div className={estilos.filaDeslizador}>
              <span>{POR.zoom}</span>
              <Deslizador
                etiqueta={POR.zoom}
                valor={diseno.encuadre.zoom}
                min={1}
                max={ZOOM_FONDO_MAX}
                step={0.01}
                textoValor={`${String(Math.round(diseno.encuadre.zoom * 100))} %`}
                alCambiar={(z) => acercar(() => z)}
              />
              <Boton variante="fantasma" onClick={() => cambiar({ encuadre: diseno.tranquilo })}>
                {POR.restablecer}
              </Boton>
            </div>
            <fieldset className={estilos.fondos}>
              <legend>{TPOR.combinacion}</legend>
              {diseno.parejas.map((p, i) => (
                <label key={p.luz}>
                  <input
                    type="radio"
                    name="tintas-portada"
                    checked={p.luz === tintas!.luz && p.sombra === tintas!.sombra}
                    aria-label={TPOR.pareja(i + 1, p.sombra, p.luz)}
                    onChange={() => cambiar({ tintas: p })}
                  />
                  <span
                    style={{ background: `linear-gradient(135deg, ${p.sombra} 50%, ${p.luz} 50%)` }}
                  />
                </label>
              ))}
            </fieldset>
            <div className={estilos.colores}>
              <SelectorColor
                etiqueta={TPOR.sombras}
                valor={tintas!.sombra}
                sugeridos={[]}
                alCambiar={(sombra) => cambiar({ tintas: { ...tintas!, sombra } })}
              />
              <SelectorColor
                etiqueta={TPOR.luces}
                valor={tintas!.luz}
                sugeridos={[]}
                alCambiar={(luz) => cambiar({ tintas: { ...tintas!, luz } })}
              />
              <SelectorColor
                etiqueta={TPOR.barrido}
                valor={barrido}
                sugeridos={SUGERIDOS_LETRA.slice(2, 7)}
                alCambiar={(c) => cambiar({ barrido: c })}
              />
            </div>
            <div className={estilos.filaDeslizador}>
              <span>{TPOR.oscurecer}</span>
              <Deslizador
                etiqueta={TPOR.oscurecer}
                valor={oscurecer}
                min={0}
                max={OSCURECER_MAX}
                step={0.05}
                textoValor={`${String(Math.round(oscurecer * 100))} %`}
                alCambiar={(o) => cambiar({ oscurecer: o })}
              />
              <span>{Math.round(oscurecer * 100)} %</span>
            </div>
            <div role="status">
              {contraste >= RATIO_MINIMO ? (
                <p className={estilos.nota}>{TPOR.bien(cifra)}</p>
              ) : (
                <AvisoEnLinea tipo="aviso">{TPOR.mal(cifra)}</AvisoEnLinea>
              )}
            </div>
            <CampoTexto
              type="text"
              etiqueta={TPOR.nombre}
              value={texto}
              maxLength={MAX_NOMBRE}
              error={errorNombre}
              onChange={(e) => setNombre(e.target.value)}
            />
            <fieldset className={estilos.destinos}>
              <legend>{TPOR.usar}</legend>
              {destinos.map(([d, etiqueta]) => (
                <label key={d}>
                  <input
                    type="radio"
                    name="destino-tema"
                    checked={destino === d}
                    onChange={() => setDestino(d)}
                  />
                  {etiqueta}
                </label>
              ))}
              {destino === 'disco' && <p className={estilos.nota}>{TPOR.discoAyuda}</p>}
            </fieldset>
          </>
        )}
        <input
          ref={archivo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          aria-label={TPOR.elegir}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void abrir(() => leerImagen(f))
          }}
        />
        <div>
          <Boton
            variante="secundario"
            cargando={leyendo}
            textoCargando={POR.leyendo}
            onClick={() => archivo.current?.click()}
          >
            {diseno ? TPOR.otra : TPOR.elegir}
          </Boton>
        </div>
      </div>
    </Dialogo>
  )
}
