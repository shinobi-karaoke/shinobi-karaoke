import {
  finEfectivo,
  sinPalabras,
  validarInvariantesLetra,
  validarPalabrasManuales,
  type ElementoLetra,
  type Letra
} from '../letra'

export type ResultadoMoverLinea =
  /** `intercambio`: las dos líneas tenían tiempos y cada una tomó los de la otra. */
  | { letra: Letra; vecina: string; intercambio: boolean }
  | { letra: null; motivo: 'extremo' | 'tiempos' }

/** Los tiempos y sus marcas son del sitio, no del texto: van con él cuando dos líneas se intercambian. */
function enElSitioDe(
  letra: Letra,
  linea: ElementoLetra,
  sitio: ElementoLetra,
  duracionMs: number
): ElementoLetra {
  const nueva: ElementoLetra = {
    ...sinPalabras(linea),
    inicio_ms: sitio.inicio_ms,
    fin_ms: sitio.fin_ms
  }
  delete nueva.origen_fin
  delete nueva.origen_inicio
  delete nueva.revisada
  delete nueva.alineacion
  delete nueva.espera
  delete nueva.seccion
  if (sitio.origen_fin) nueva.origen_fin = sitio.origen_fin
  if (sitio.origen_inicio) nueva.origen_inicio = sitio.origen_inicio
  if (sitio.espera) nueva.espera = sitio.espera
  if (sitio.seccion) nueva.seccion = sitio.seccion

  // Las palabras siguen a su texto, repartidas en el tramo nuevo con la misma proporción.
  const propias = linea.origen_palabras === 'manual' || linea.origen_palabras === 'auto'
  const a = linea.inicio_ms
  const b = finEfectivo(letra, linea.id, duracionMs)
  const c = sitio.inicio_ms
  const d = finEfectivo(letra, sitio.id, duracionMs)
  if (!propias || !linea.palabras || a === null || b === null || c === null || d === null)
    return nueva
  const llevar = (ms: number) => Math.round(c + ((ms - a) * (d - c)) / Math.max(1, b - a))
  const palabras = linea.palabras.map((p) => ({
    ...p,
    inicio_ms: llevar(p.inicio_ms),
    fin_ms: llevar(p.fin_ms)
  }))
  return validarPalabrasManuales({ texto: linea.texto, inicio_ms: c, palabras }, d).length > 0
    ? nueva
    : { ...nueva, palabras, origen_palabras: linea.origen_palabras }
}

function conSeccion(linea: ElementoLetra, seccion: ElementoLetra['seccion']): ElementoLetra {
  if (linea.seccion === seccion) return linea
  const copia = { ...linea }
  delete copia.seccion
  return seccion ? { ...copia, seccion } : copia
}

/**
 * Sube (`-1`) o baja (`1`) una línea un puesto; las pausas se quedan donde están. Conserva su texto, su
 * parte y sus tiempos. Si la vecina también tiene tiempos, el orden lo mandan los inicios: las dos
 * intercambian su sitio en la canción. Pura: no muta la entrada.
 */
export function moverLinea(
  letra: Letra,
  id: string,
  sentido: -1 | 1,
  duracionMs: number
): ResultadoMoverLinea {
  const i = letra.lineas.findIndex((l) => l.id === id && l.tipo === 'linea')
  let j = i + sentido
  while (letra.lineas[j]?.tipo === 'pausa') j += sentido
  const linea = letra.lineas[i]
  const vecina = letra.lineas[j]
  if (!linea || !vecina) return { letra: null, motivo: 'extremo' }

  const problemas = validarInvariantesLetra(letra.lineas, letra).length
  const probar = (enI: ElementoLetra, enJ: ElementoLetra): Letra | null => {
    const lineas = letra.lineas.map((l, k) => (k === i ? enI : k === j ? enJ : l))
    return validarInvariantesLetra(lineas, letra).length <= problemas ? { ...letra, lineas } : null
  }
  if (linea.inicio_ms === null || vecina.inicio_ms === null) {
    // La parte de la canción empieza en el sitio, no en el texto.
    const directa = probar(conSeccion(vecina, linea.seccion), conSeccion(linea, vecina.seccion))
    if (directa) return { letra: directa, vecina: vecina.id, intercambio: false }
  }
  const cruzada = probar(
    enElSitioDe(letra, vecina, linea, duracionMs),
    enElSitioDe(letra, linea, vecina, duracionMs)
  )
  return cruzada
    ? { letra: cruzada, vecina: vecina.id, intercambio: true }
    : { letra: null, motivo: 'tiempos' }
}
