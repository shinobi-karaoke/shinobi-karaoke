import { useEffect, useMemo, useRef, useState } from 'react'
import type { AjustePortada, PortadaNueva } from '@shared/portada'
import { AvisoEnLinea } from '../../componentes/AvisoEnLinea'
import { Boton } from '../../componentes/Boton'
import { AjustarPortada, ajusteInicial } from './AjustarPortada'
import { leerDeUrl, leerImagen } from './imagen'
import { POR } from './textos'
import estilos from './portada.module.css'

/** Elegir, ajustar y quitar la portada (spec 03). Se usa al añadir la canción y desde su tarjeta. */
export function SelectorPortada({
  url,
  original,
  miniatura,
  alCambiar
}: {
  /** La portada de ahora, ya compuesta. */
  url: string | null
  /** De dónde volver a leer la imagen de partida, con su encuadre. */
  original: { url: string; ajuste: AjustePortada } | null
  /** Miniatura del video, si la hay. */
  miniatura: string | null
  alCambiar(portada: PortadaNueva | null): Promise<void>
}) {
  const archivo = useRef<HTMLInputElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const [leyendo, setLeyendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [abierto, setAbierto] = useState<{
    imagen: HTMLCanvasElement
    ajuste: AjustePortada
  } | null>(null)

  const leer = async (de: () => Promise<HTMLCanvasElement>, ajuste?: AjustePortada) => {
    setLeyendo(true)
    setError(null)
    try {
      const imagen = await de()
      setAbierto({ imagen, ajuste: ajuste ?? ajusteInicial(imagen) })
    } catch {
      setError(POR.errorLeer)
    }
    setLeyendo(false)
  }
  return (
    <div>
      <div className={estilos.selector}>
        {url ? <img src={url} alt={POR.alt} /> : <p className={estilos.nota}>{POR.vacia}</p>}
        <input
          ref={archivo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          aria-label={POR.elegir}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void leer(() => leerImagen(f))
          }}
        />
        <Boton
          ref={boton}
          cargando={leyendo}
          textoCargando={POR.leyendo}
          onClick={() => archivo.current?.click()}
        >
          {url ? POR.otra : POR.elegir}
        </Boton>
        {original && (
          <Boton
            variante="fantasma"
            disabled={leyendo}
            onClick={() => void leer(() => leerDeUrl(original.url), original.ajuste)}
          >
            {POR.ajustar}
          </Boton>
        )}
        {miniatura && !url && (
          <Boton
            variante="fantasma"
            disabled={leyendo}
            onClick={() => void leer(() => leerDeUrl(miniatura))}
          >
            {POR.miniatura}
          </Boton>
        )}
        {url && (
          <Boton
            variante="fantasma"
            disabled={leyendo}
            onClick={() => {
              boton.current?.focus()
              alCambiar(null).catch(() => setError(POR.errorGuardar))
            }}
          >
            {POR.quitar}
          </Boton>
        )}
      </div>
      {error && <AvisoEnLinea tipo="error">{error}</AvisoEnLinea>}
      {abierto && (
        <AjustarPortada
          imagen={abierto.imagen}
          inicial={abierto.ajuste}
          alCancelar={() => setAbierto(null)}
          alUsar={async (p) => {
            await alCambiar(p)
            setAbierto(null)
          }}
        />
      )}
    </div>
  )
}

const aDataUrl = (jpeg: Uint8Array): string => {
  let binario = ''
  for (let i = 0; i < jpeg.length; i += 8192) {
    binario += String.fromCharCode(...jpeg.subarray(i, i + 8192))
  }
  return `data:image/jpeg;base64,${btoa(binario)}`
}

/** Portada de una canción que aún no existe: se guarda al crearla. */
export function SelectorPortadaNueva({
  valor,
  miniatura,
  alCambiar
}: {
  valor: PortadaNueva | null
  miniatura: string | null
  alCambiar(portada: PortadaNueva | null): void
}) {
  const urls = useMemo(
    () => valor && { imagen: aDataUrl(valor.imagen), original: aDataUrl(valor.original) },
    [valor]
  )
  // El último valor, por si la vista se desmonta mientras se ajusta.
  const cambiar = useRef(alCambiar)
  useEffect(() => {
    cambiar.current = alCambiar
  })
  return (
    <fieldset className={estilos.grupo}>
      <legend>{POR.etiqueta}</legend>
      <SelectorPortada
        url={urls?.imagen ?? null}
        original={valor && urls ? { url: urls.original, ajuste: valor.ajuste } : null}
        miniatura={miniatura}
        alCambiar={async (p) => cambiar.current(p)}
      />
    </fieldset>
  )
}
