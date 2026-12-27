import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ZOOM_FONDO_MAX } from '@shared/estilo'
import {
  ALTO_PORTADA,
  ANCHO_PORTADA,
  FORMATOS_PORTADA,
  PROPORCION_CUADRADA,
  type AjustePortada,
  type PortadaNueva
} from '@shared/portada'
import { AvisoEnLinea } from '../../componentes/AvisoEnLinea'
import { Boton } from '../../componentes/Boton'
import { ControlSegmentado } from '../../componentes/ControlSegmentado'
import { Deslizador } from '../../componentes/Deslizador'
import { Dialogo } from '../../componentes/Dialogo'
import { aJpeg, coloresSugeridos, dibujarPortada, mover, ventanaDe } from './componer'
import { POR } from './textos'
import estilos from './portada.module.css'

const PASO_TECLA = 24

export const ajusteInicial = (img: HTMLCanvasElement): AjustePortada => ({
  formato: img.width / img.height < PROPORCION_CUADRADA ? 'cuadrada' : 'panoramica',
  x: 0.5,
  y: 0.5,
  zoom: 1,
  fondo: 'difuminado'
})

function muestrasDe(img: HTMLCanvasElement): ReturnType<typeof coloresSugeridos> {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) return []
  ctx.drawImage(img, 0, 0, 64, 64)
  return coloresSugeridos(ctx.getImageData(0, 0, 64, 64).data)
}

/** Diálogo «Ajustar la imagen» (spec 03): formato, encuadre y fondo de los lados. */
export function AjustarPortada({
  imagen,
  inicial,
  alUsar,
  alCancelar
}: {
  imagen: HTMLCanvasElement
  inicial: AjustePortada
  alUsar(portada: PortadaNueva): Promise<void>
  alCancelar(): void
}) {
  const [ajuste, setAjuste] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(false)
  const mesa = useRef<HTMLCanvasElement>(null)
  const tarjeta = useRef<HTMLCanvasElement>(null)
  const punto = useRef<{ x: number; y: number } | null>(null)
  const sugeridos = useMemo(() => muestrasDe(imagen), [imagen])
  const { formato, fondo, zoom } = ajuste

  useEffect(() => {
    for (const l of [mesa.current, tarjeta.current]) if (l) dibujarPortada(l, imagen, ajuste)
  }, [imagen, ajuste])

  const acercar = (z: number): void =>
    setAjuste((a) => ({ ...a, zoom: Math.min(ZOOM_FONDO_MAX, Math.max(1, z)) }))
  const desplazar = (dx: number, dy: number): void =>
    setAjuste((a) => mover(imagen, ventanaDe(a.formato, ANCHO_PORTADA, ALTO_PORTADA), a, dx, dy))

  // `wheel` de React es pasivo y no deja evitar el desplazamiento del diálogo.
  useEffect(() => {
    const l = mesa.current
    if (!l) return
    const rueda = (e: WheelEvent): void => {
      e.preventDefault()
      setAjuste((a) => ({
        ...a,
        zoom: Math.min(ZOOM_FONDO_MAX, Math.max(1, a.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)))
      }))
    }
    l.addEventListener('wheel', rueda, { passive: false })
    return () => l.removeEventListener('wheel', rueda)
  }, [])

  const alArrastrar = (e: PointerEvent<HTMLCanvasElement>): void => {
    const p = punto.current
    if (!p) return
    const escala = ANCHO_PORTADA / e.currentTarget.getBoundingClientRect().width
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
    else if (e.key === '+') acercar(zoom + 0.1)
    else if (e.key === '-') acercar(zoom - 0.1)
    else return
    e.preventDefault()
  }
  const usar = async (): Promise<void> => {
    setGuardando(true)
    setError(false)
    try {
      const final = document.createElement('canvas')
      final.width = ANCHO_PORTADA
      final.height = ALTO_PORTADA
      dibujarPortada(final, imagen, ajuste)
      await alUsar({
        imagen: await aJpeg(final, 0.88),
        original: await aJpeg(imagen, 0.9),
        ajuste
      })
    } catch {
      setError(true)
      setGuardando(false)
    }
  }
  const sugerido = sugeridos.find((s) => s.color === fondo)
  return (
    <Dialogo
      abierto
      titulo={POR.titulo}
      ancho="40rem"
      onCancelar={() => !guardando && alCancelar()}
      enfoqueInicial="[data-mesa]"
      acciones={
        <>
          <Boton onClick={alCancelar} disabled={guardando}>
            {POR.cancelar}
          </Boton>
          <Boton
            variante="primario"
            cargando={guardando}
            textoCargando={POR.guardando}
            onClick={() => void usar()}
          >
            {POR.usar}
          </Boton>
        </>
      }
    >
      <div className={estilos.cuerpo}>
        <ControlSegmentado
          etiqueta={POR.formato}
          valor={formato}
          opciones={FORMATOS_PORTADA.map((f) => ({ valor: f, etiqueta: POR.formatos[f] }))}
          onCambio={(f) => setAjuste((a) => ({ ...a, formato: f, x: 0.5, y: 0.5, zoom: 1 }))}
        />
        {/* Lienzo que se maneja con ratón y teclado, como un editor de imagen. */}
        <canvas
          ref={mesa}
          data-mesa
          role="application" // eslint-disable-line jsx-a11y/no-interactive-element-to-noninteractive-role
          aria-label={POR.mesa}
          tabIndex={0}
          width={ANCHO_PORTADA}
          height={ALTO_PORTADA}
          className={estilos.mesa}
          onKeyDown={alTeclear}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            punto.current = { x: e.clientX, y: e.clientY }
          }}
          onPointerMove={alArrastrar}
          onPointerUp={() => (punto.current = null)}
          onPointerCancel={() => (punto.current = null)}
        />
        <p className={estilos.nota}>{POR.ayuda}</p>
        <div className={estilos.fila}>
          <span>{POR.zoom}</span>
          <Deslizador
            etiqueta={POR.zoom}
            valor={zoom}
            min={1}
            max={ZOOM_FONDO_MAX}
            step={0.01}
            textoValor={`${Math.round(zoom * 100)} %`}
            alCambiar={acercar}
          />
          <Boton
            variante="fantasma"
            onClick={() => setAjuste((a) => ({ ...a, x: 0.5, y: 0.5, zoom: 1 }))}
          >
            {POR.restablecer}
          </Boton>
        </div>
        {formato === 'cuadrada' && (
          <fieldset className={estilos.fondos}>
            <legend>{POR.fondo}</legend>
            {['difuminado', ...sugeridos.map((s) => s.color)].map((c, i) => (
              <label key={c}>
                <input
                  type="radio"
                  name="fondo-portada"
                  checked={fondo === c}
                  aria-label={i === 0 ? POR.difuminado : POR.color(c, sugeridos[i - 1]!.origen)}
                  onChange={() => setAjuste((a) => ({ ...a, fondo: c }))}
                />
                <span
                  className={i === 0 ? estilos.muestraDifuminada : undefined}
                  style={i === 0 ? undefined : { background: c }}
                />
              </label>
            ))}
            <label className={estilos.otro}>
              <input
                type="color"
                value={fondo === 'difuminado' ? (sugeridos[0]?.color ?? '#000000') : fondo}
                onChange={(e) => {
                  const c = e.target.value
                  setAjuste((a) => ({ ...a, fondo: c }))
                }}
              />
              {POR.otroColor}
            </label>
            <p className={estilos.nota}>
              {fondo === 'difuminado'
                ? POR.difuminado
                : sugerido
                  ? POR.color(sugerido.color, sugerido.origen)
                  : POR.propio(fondo)}
            </p>
          </fieldset>
        )}
        <div>
          <p className={estilos.nota}>{POR.tarjeta}</p>
          <canvas
            ref={tarjeta}
            aria-hidden="true"
            width={ANCHO_PORTADA / 2}
            height={ALTO_PORTADA / 2}
            className={estilos.tarjeta}
          />
        </div>
        {error && <AvisoEnLinea tipo="error">{POR.errorGuardar}</AvisoEnLinea>}
      </div>
    </Dialogo>
  )
}
