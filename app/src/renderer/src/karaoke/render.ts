import {
  CUENTA_MS,
  ESPERA_LEGADA,
  SILENCIO_SIN_LETRA_MS,
  UMBRAL_PRIMERA_ENTRADA_MS,
  esperaDelHueco,
  type Espera,
  type EsperaHueco
} from '@shared/espera'
import {
  APARICION_BLOQUE_MS,
  ANTICIPO_CAMBIO_MS,
  DURACION_CAMBIO_MS,
  LUZ_MS,
  NIVELES_ZONA_MS,
  RETRASO_CASCADA,
  SOLAPE_CAMBIO_MS,
  FRACCION_ENTRADA,
  FUNDIDO_RETIRADA_MS,
  MINIMO_ANIMADO_MS,
  PANTALLA_PREDETERMINADA,
  RETIRADA_MS,
  ZONA_ANTICIPACION_MS,
  ZONA_OPACIDAD_ANUNCIADA,
  ZONA_OPACIDAD_INACTIVA,
  pasadasEfectivas,
  type Pantalla,
  esPorPaginas,
  lineasPorMitad,
  type TransicionPantalla
} from '@shared/pantalla'
import { finEfectivo, palabrasVisibles, type ElementoLetra, type Letra } from '@shared/letra'

export interface LineaRender {
  id: string
  texto: string
  progreso: number
  palabras: { texto: string; progreso: number }[] | null
}

export interface EsperaFotograma {
  origenMs: number
  destinoMs: number
  restanteMs: number
  fraccion: number
  primera: boolean
  puntos: 0 | 1 | 2 | 3
  cuenta: 1 | 2 | 3 | null
  barra: boolean
  /** Identifica el hueco (`origen:destino`); solo cambia al empezar una espera. */
  clave: string
}

/** Una línea del bloque: su puesto antes y después del cambio en curso (ADR 0022 §2). */
export interface LineaEnPantalla extends LineaRender {
  /** Puesto entero antes del cambio en curso (o el actual si no hay cambio). 0 = activa, +k futuras, −k ya cantadas. */
  desde: number
  /** Puesto entero tras el cambio en curso. */
  hacia: number
  /** 0–1, ya con la curva; 1 si no hay cambio en curso. */
  avance: number
  /** Factor de opacidad 1→0 de la retirada a los 2 s (1 si no aplica). */
  retirada: number
  /**
   * Solo en «Estrofa quieta» y «Corriente»: 0–1, cuánto es la línea principal. Su tamaño y su luz no
   * dependen del puesto.
   */
  luz?: number
  /** Solo en «Estrofa quieta»: su sitio fijo en la página. */
  pagina?: { orden: number; total: number; mitad?: 0 | 1 }
  /** Solo en zonas: el nivel propio de la línea y el de su insignia. */
  enfasis?: EnfasisLinea
}

/** Niveles propios de una línea dentro de su zona (propuesta 040), 0–1. */
export interface EnfasisLinea {
  /** Sustituye a `opacidadZona` para esta línea. */
  opacidad: number
  /** Opacidad de su insignia. */
  insignia: number
  /** Relleno de su insignia: 0 solo borde, 1 llena. */
  relleno: number
}

export interface CambioEnCurso {
  tipo: TransicionPantalla
  inicioMs: number
  duracionMs: number
  avance: number
}

export interface FotogramaLetra {
  titulo: { titulo: string; artista: string } | null
  /** En orden de letra; en reposo como mucho N, durante un cambio N + 1. */
  lineas: LineaEnPantalla[]
  cambio: CambioEnCurso | null
  /** Factor 0→1 del fundido de aparición del bloque tras el título. */
  aparicion: number
  espera: EsperaFotograma | null
  /** 0–1: los indicadores aparecen con el avance de la salida en dos tiempos; 0 si no hay espera. */
  esperaAparicion: number
  /** Derivado con la semántica de 0.2.1: la línea que suena (null en un hueco, también en un relevo). */
  actual: LineaRender | null
  /** Derivado con la semántica de 0.2.1: la siguiente línea con inicio. */
  siguiente: LineaRender | null
  /** Ids visibles en orden: la vista solo vuelve a renderizar React cuando cambia. */
  claveLineas: string
  /**
   * Solo en zonas (`subidaAlSalir`): opacidad de su línea principal, 1 si suena, 0,65 si se anuncia y
   * 0,35 en espera (ADR 0029 §4 bis, propuesta 040). Ausente fuera de las zonas.
   */
  opacidadZona?: number
  /** 0–1: la letra se desvanece durante un silencio muy largo. Ausente = 1. */
  visibilidad?: number
}

export type ContextoRender = {
  duracionMs: number
  titulo: string
  artista: string
  espera?: Espera
  /** Ausente = PANTALLA_PREDETERMINADA. */
  pantalla?: Pantalla
  /** Ausente = completo. Con reducido, todas las duraciones valen 0. */
  movimiento?: 'completo' | 'reducido'
  /**
   * Solo para zonas (ADR 0029 §4 bis): sin líneas ya cantadas, el «dos tiempos» dejaría vacío el sitio
   * de la próxima; la salida de una línea y la subida de la siguiente van en un solo cambio, en el fin.
   */
  subidaAlSalir?: boolean
}
/** Solo se usa la lista de líneas: una subsecuencia de una letra da fotogramas independientes. */
type ConLineas = Pick<Letra, 'lineas'>
type LineaConInicio = ElementoLetra & { inicio_ms: number }

/** Estado en reposo del bloque: `a` es la línea activa (ocupado) o la última salida (vacío); −1 = antes de la primera. */
interface Estado {
  a: number
  ocupado: boolean
}
interface Suceso {
  inicio: number
  dur: number
  salida: boolean
  desde: Estado
  hacia: Estado
  /** «Corriente»: avanza a ritmo constante mientras se canta. */
  lineal?: boolean
}
/** Una página de «Estrofa quieta»: líneas `[desde, hasta)` y cuándo se va. */
interface Pagina {
  desde: number
  hasta: number
  giro: number
  dur: number
}
interface Indice {
  lineas: LineaConInicio[]
  fines: number[]
  /** Fin más tardío de las líneas hasta cada una: con voces a la vez, hay silencio solo después de él. */
  finesMax: number[]
  sucesos: Suceso[]
  /** Primera línea de la «frase» de cada línea: tras un hueco de más de RETIRADA_MS no hay ya cantadas anteriores. */
  cortes: number[]
  /** La línea cierra una frase (hueco posterior > RETIRADA_MS o es la última). */
  cierres: boolean[]
  /** Cuándo se enciende y se apaga la luz de cada línea. */
  luces: { enciende: number; apaga: number }[]
  luzMs: number
  paginas: Pagina[]
  cambioMs: number
  retiradaMs: number
  aparicionMs: number
  pantalla: Pantalla
  pasadas: number
  futuras: number
}

/** Los sucesos se cachean por la lista de líneas recibida (ADR 0029 §4 bis: una zona = una subsecuencia). */
const indices = new WeakMap<Letra['lineas'], Map<string, Indice>>()
/** Tras un hueco, lo que aguanta una página ya cantada. */
const PAUSA_PAGINA_MS = 800
/** Parte del giro de página en que se apaga la anterior. */
const MITAD_GIRO = 0.45
const ANTES: Estado = { a: -1, ocupado: false }

export function curvaCambio(x: number): number {
  const c = Math.max(0, Math.min(1, x))
  return c < 0.5 ? 4 * c ** 3 : 1 - (2 - 2 * c) ** 3 / 2
}

const curvaLuz = (x: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)))

export function puestoEn(e: Estado, j: number, subidaAlSalir = false): number {
  if (e.ocupado) return j - e.a
  if (subidaAlSalir) return j - e.a - 1
  return j <= e.a ? j - e.a - 1 : j - e.a
}

function construirIndice(
  letra: ConLineas,
  duracionMs: number,
  pantalla: Pantalla,
  reducido: boolean,
  espera: Espera
): Indice {
  const todas = letra.lineas
  // `finEfectivo` busca por id en la lista: se le da solo el trozo hasta la siguiente con inicio (O(1) por línea).
  const siguientes: number[] = new Array(todas.length)
  let proxima = -1
  for (let k = todas.length - 1; k >= 0; k--) {
    siguientes[k] = proxima
    if (todas[k]!.inicio_ms !== null) proxima = k
  }
  const lineas: LineaConInicio[] = []
  const fines: number[] = []
  todas.forEach((linea, k) => {
    if (linea.tipo !== 'linea' || linea.inicio_ms === null) return
    const trozo = todas.slice(k, siguientes[k]! === -1 ? k + 2 : siguientes[k]! + 1)
    lineas.push(linea as LineaConInicio)
    fines.push(Math.max(linea.inicio_ms, finEfectivo({ lineas: trozo }, linea.id, duracionMs)!))
  })
  const nominal = reducido ? 0 : DURACION_CAMBIO_MS[pantalla.transicion]
  const corriente = pantalla.transicion === 'corriente' && !reducido
  /** Con la cuenta en el centro, la línea no puede llegar antes de tiempo. */
  const esperada = (i: number) =>
    esperaDelHueco(
      espera,
      lineas[i]!.espera,
      i === 0 ? null : lineas[i]!.inicio_ms - fines[i - 1]!
    ) !== null
  const entrada = (i: number, libre: number): number => {
    const { inicio_ms } = lineas[i]!
    if (nominal === 0 || esperada(i)) return inicio_ms
    const fin = i > 0 ? fines[i - 1]! - SOLAPE_CAMBIO_MS : -Infinity
    return Math.min(inicio_ms, Math.max(libre, fin, inicio_ms - ANTICIPO_CAMBIO_MS))
  }
  const sucesos: Suceso[] = []
  const luces: Indice['luces'] = []
  const cortes: number[] = []
  const cierres: boolean[] = []
  let corte = 0
  const hayRelevo = (i: number): boolean =>
    i + 1 < lineas.length && lineas[i + 1]!.inicio_ms - fines[i]! <= RETIRADA_MS && !esperada(i + 1)
  /** Lo que se adelanta se suma a lo que puede durar la entrada. */
  const duracionEntrada = (i: number, inicio: number): number => {
    const { inicio_ms } = lineas[i]!
    const d = Math.min(
      nominal,
      inicio_ms - inicio + FRACCION_ENTRADA * Math.max(0, fines[i]! - inicio_ms)
    )
    return d < MINIMO_ANIMADO_MS ? 0 : d
  }
  lineas.forEach((linea, i) => {
    const siguiente = lineas[i + 1]
    const hueco = siguiente ? siguiente.inicio_ms - fines[i]! : Infinity
    if (i > 0 && lineas[i]!.inicio_ms - fines[i - 1]! > RETIRADA_MS) corte = i
    cortes.push(corte)
    cierres.push(hueco > RETIRADA_MS)
    const previo = sucesos.at(-1)
    const inicio = entrada(i, previo ? previo.inicio + previo.dur : -Infinity)
    const antes = luces.at(-1)
    luces.push({ enciende: entrada(i, -Infinity), apaga: fines[i]! })
    // En un relevo la luz pasa de una a otra a la vez.
    if (antes && hayRelevo(i - 1)) antes.apaga = luces[i]!.enciende
    if (corriente) {
      let desde = linea.inicio_ms
      if (!previo?.hacia.ocupado) {
        const dur = duracionEntrada(i, inicio)
        const base = previo ? previo.hacia : ANTES
        sucesos.push({ inicio, dur, salida: false, desde: base, hacia: { a: i, ocupado: true } })
        desde = Math.max(desde, inicio + dur)
      }
      // Sube mientras se canta: hasta la siguiente o, antes de un hueco, dejando libre el centro.
      const relevo = hayRelevo(i)
      const hasta = relevo ? siguiente!.inicio_ms : fines[i]!
      sucesos.push({
        inicio: desde,
        dur: Math.max(0, hasta - desde),
        salida: !relevo,
        lineal: true,
        desde: { a: i, ocupado: true },
        hacia: relevo ? { a: i + 1, ocupado: true } : { a: i, ocupado: false }
      })
      return
    }
    sucesos.push({
      inicio,
      dur: duracionEntrada(i, inicio),
      salida: false,
      desde: previo ? previo.hacia : ANTES,
      hacia: { a: i, ocupado: true }
    })
    if (siguiente && hueco < nominal) return // relevo: un solo cambio, en el inicio siguiente
    sucesos.push({
      inicio: fines[i]!,
      dur: nominal,
      salida: true,
      desde: { a: i, ocupado: true },
      hacia: { a: i, ocupado: false }
    })
  })
  const finesMax: number[] = []
  fines.forEach((fin, i) => finesMax.push(Math.max(fin, finesMax[i - 1] ?? -Infinity)))
  // «Estrofa quieta»: páginas de N líneas que no cruzan un hueco largo.
  // Por mitades, una página es la frase entera: dentro, cada mitad se renueva por su cuenta.
  const maximo = pantalla.transicion === 'mitades' ? Infinity : pantalla.lineas
  const paginas: Pagina[] = []
  lineas.forEach((linea, i) => {
    const p = paginas.at(-1)
    const hueco = i > 0 ? linea.inicio_ms - finesMax[i - 1]! : Infinity
    if (p && i - p.desde < maximo && hueco <= RETIRADA_MS && !esperada(i)) {
      p.hasta = i + 1
      return
    }
    if (p) {
      if (hueco > RETIRADA_MS || esperada(i)) {
        p.dur = reducido ? 0 : DURACION_CAMBIO_MS.estrofa
        p.giro = Math.min(finesMax[i - 1]! + PAUSA_PAGINA_MS, linea.inicio_ms - p.dur)
      } else {
        p.dur = reducido ? 0 : Math.max(300, Math.min(DURACION_CAMBIO_MS.estrofa, hueco + 300))
        p.giro = Math.min(
          linea.inicio_ms,
          Math.max(finesMax[i - 1]! - SOLAPE_CAMBIO_MS, linea.inicio_ms - p.dur)
        )
      }
    }
    paginas.push({ desde: i, hasta: i + 1, giro: Infinity, dur: 0 })
  })
  return {
    lineas,
    fines,
    finesMax,
    luces,
    luzMs: reducido ? 0 : LUZ_MS,
    paginas,
    sucesos,
    cortes,
    cierres,
    cambioMs: nominal,
    retiradaMs: reducido ? 0 : FUNDIDO_RETIRADA_MS,
    aparicionMs: reducido ? 0 : APARICION_BLOQUE_MS,
    pantalla,
    pasadas: pasadasEfectivas(pantalla),
    futuras: pantalla.lineas - 1 - pasadasEfectivas(pantalla)
  }
}

function indicePara(letra: ConLineas, duracionMs: number, ctx: ContextoRender): Indice {
  const pantalla = ctx.pantalla ?? PANTALLA_PREDETERMINADA
  const reducido = ctx.movimiento === 'reducido'
  const espera = ctx.espera ?? ESPERA_LEGADA
  const clave = `${duracionMs}|${pantalla.lineas}|${pasadasEfectivas(pantalla)}|${pantalla.transicion}|${reducido}|${JSON.stringify(espera)}`
  let porClave = indices.get(letra.lineas)
  if (!porClave) {
    porClave = new Map()
    indices.set(letra.lineas, porClave)
  }
  let indice = porClave.get(clave)
  if (!indice) {
    indice = construirIndice(letra, duracionMs, pantalla, reducido, espera)
    porClave.set(clave, indice)
  }
  return indice
}

function progreso(t: number, inicio: number, fin: number): number {
  return Math.max(0, Math.min(1, (t - inicio) / (fin - inicio)))
}

function dibujar(
  linea: ElementoLetra,
  proporcion: number,
  proporcionPalabra: (palabra: NonNullable<ElementoLetra['palabras']>[number], i: number) => number
): LineaRender {
  // Solo las palabras hechas a mano se pintan una a una; las importadas se barren con la línea.
  return {
    id: linea.id,
    texto: linea.texto,
    progreso: proporcion,
    palabras:
      palabrasVisibles(linea)?.map((p, i) => ({
        texto: p.texto,
        progreso: proporcionPalabra(p, i)
      })) ?? null
  }
}

/** La letra vuelve con tiempo para leerla antes de cantar. */
const REGRESO_LETRA_MS = 4000

/** Cuánto se ve la letra en un hueco con indicador: en uno muy largo se va y vuelve antes de la entrada. */
function visibilidadEnHueco(
  cfg: Espera,
  t: number,
  { origenMs, destinoMs, primera }: EsperaFotograma,
  fundidoMs: number
): number {
  if (primera || cfg.ocultar_letra === false || destinoMs - origenMs < SILENCIO_SIN_LETRA_MS)
    return 1
  const rampa = (desde: number) =>
    fundidoMs === 0 ? (t >= desde ? 1 : 0) : Math.max(0, Math.min(1, (t - desde) / fundidoMs))
  return Math.max(1 - rampa(origenMs + RETIRADA_MS), rampa(destinoMs - REGRESO_LETRA_MS))
}

function esperaEn(
  cancion: Espera,
  propia: EsperaHueco | undefined,
  t: number,
  previaFin: number | null,
  destino: number
): EsperaFotograma | null {
  const primera = previaFin === null
  const cfg = esperaDelHueco(cancion, propia, primera ? null : destino - previaFin)
  if (!cfg) return null
  const origen = primera ? destino - UMBRAL_PRIMERA_ENTRADA_MS : previaFin
  const restante = destino - t
  const cuentaActiva = restante <= CUENTA_MS
  const digito = Math.ceil(restante / 1000) as 1 | 2 | 3
  return {
    origenMs: origen,
    destinoMs: destino,
    restanteMs: restante,
    fraccion: progreso(t, origen, destino),
    primera,
    puntos: cfg.puntos && cuentaActiva ? digito : 0,
    cuenta: cfg.cuenta && cuentaActiva ? digito : null,
    barra: cfg.barra,
    clave: `${origen}:${destino}`
  }
}

function enPantalla(
  linea: LineaConInicio,
  t: number,
  fin: number,
  posicion: Pick<LineaEnPantalla, 'desde' | 'hacia' | 'avance' | 'retirada'>
): LineaEnPantalla {
  const activa = t >= linea.inicio_ms && t < fin
  const base = dibujar(linea, progreso(t, linea.inicio_ms, fin), (p) =>
    progreso(t, p.inicio_ms, p.fin_ms)
  )
  return { ...base, palabras: activa ? base.palabras : null, ...posicion }
}

function vacio(titulo: FotogramaLetra['titulo']): FotogramaLetra {
  return {
    titulo,
    lineas: [],
    cambio: null,
    aparicion: 0,
    espera: null,
    esperaAparicion: 0,
    actual: null,
    siguiente: null,
    claveLineas: ''
  }
}

/**
 * «Estrofa quieta»: la página de `t`, con sus líneas siempre en el mismo sitio. Una se apaga y después
 * entra la siguiente, así que nunca hay dos a la vez.
 */
function paginaEn(indice: Indice, t: number, luzDe: (j: number) => number): LineaEnPantalla[] {
  const { lineas, fines, finesMax, paginas } = indice
  let k = 0
  while (k < paginas.length - 1 && t >= paginas[k]!.giro) k++
  let visible = 1
  const anterior = paginas[k - 1]
  if (anterior && t < anterior.giro + anterior.dur) {
    const x = (t - anterior.giro) / anterior.dur
    if (x < MITAD_GIRO) k--
    visible =
      x < MITAD_GIRO ? 1 - curvaLuz(x / MITAD_GIRO) : curvaLuz((x - MITAD_GIRO) / (1 - MITAD_GIRO))
  }
  const p = paginas[k]!
  if (k === paginas.length - 1) {
    const sobra = t - finesMax[p.hasta - 1]! - RETIRADA_MS
    if (sobra >= 0) visible = indice.retiradaMs === 0 ? 0 : 1 - sobra / indice.retiradaMs
  }
  if (visible <= 0) return []
  // La que suena o, en un hueco, la próxima.
  let actual = p.desde
  while (actual < p.hasta - 1 && t >= lineas[actual + 1]!.inicio_ms) actual++
  const mitades = indice.pantalla.transicion === 'mitades' ? mitadesEn(indice, p, actual, t) : null
  return lineas.slice(p.desde, p.hasta).flatMap((linea, orden): LineaEnPantalla[] => {
    const j = p.desde + orden
    const mitad = mitades?.(orden)
    if (mitad && mitad.visible <= 0) return []
    return [
      {
        ...enPantalla(linea, t, fines[j]!, {
          desde: j - actual,
          hacia: j - actual,
          avance: 1,
          retirada: visible * (mitad?.visible ?? 1)
        }),
        luz: luzDe(j),
        pagina: {
          orden,
          total: p.hasta - p.desde,
          ...(mitad?.lado !== undefined && { mitad: mitad.lado })
        }
      }
    ]
  })
}

/**
 * «Por mitades»: se ve el grupo que se canta y, en la otra mitad, el que viene. El ya cantado se queda
 * hasta que empieza el siguiente; entonces deja su sitio al que toca después.
 */
function mitadesEn(
  indice: Indice,
  p: Pagina,
  actual: number,
  t: number
): (orden: number) => { visible: number; lado?: 0 | 1 } {
  const { lineas, finesMax, pantalla, luzMs } = indice
  const n = lineasPorMitad(pantalla)
  const total = Math.ceil((p.hasta - p.desde) / n)
  if (total === 1) return () => ({ visible: 1 })
  const grupo = Math.floor((actual - p.desde) / n)
  const inicio = p.desde + grupo * n
  // La anterior puede acabar un poco después de que empiece esta.
  const giro = grupo === 0 ? -Infinity : Math.max(lineas[inicio]!.inicio_ms, finesMax[inicio - 1]!)
  const dur = luzMs === 0 ? 0 : DURACION_CAMBIO_MS.mitades
  const x = dur === 0 ? (t >= giro ? 1 : 0) : Math.max(0, Math.min(1, (t - giro) / dur))
  return (orden) => {
    const g = Math.floor(orden / n)
    const lado = (g % 2) as 0 | 1
    if (g === grupo) return { visible: 1, lado }
    // En la última, la ya cantada no tiene quien la releve: se queda.
    if (g === grupo - 1)
      return { visible: grupo === total - 1 ? 1 : 1 - curvaLuz(x / MITAD_GIRO), lado }
    if (g === grupo + 1) return { visible: curvaLuz((x - MITAD_GIRO) / (1 - MITAD_GIRO)), lado }
    return { visible: 0, lado }
  }
}

export function fotogramaEn(
  letra: ConLineas,
  tLetraMs: number,
  ctx: ContextoRender
): FotogramaLetra {
  const { duracionMs, titulo, artista } = ctx
  const indice = indicePara(letra, duracionMs, ctx)
  const { lineas, fines, sucesos, pasadas, futuras } = indice
  const primera = lineas[0]
  if (!primera || tLetraMs < primera.inicio_ms - 4000) {
    return vacio({ titulo, artista })
  }
  const t = tLetraMs

  // Último suceso con inicio <= t (búsqueda binaria).
  let izq = 0
  let der = sucesos.length
  while (izq < der) {
    const centro = (izq + der) >>> 1
    if (sucesos[centro]!.inicio <= t) izq = centro + 1
    else der = centro
  }
  const suceso = sucesos[izq - 1]
  const enCurso = !!suceso && suceso.dur > 0 && t < suceso.inicio + suceso.dur
  const origen = suceso ? (enCurso ? suceso.desde : suceso.hacia) : ANTES
  const destino = suceso ? suceso.hacia : ANTES
  const { transicion } = indice.pantalla
  const crudo = enCurso ? (t - suceso!.inicio) / suceso!.dur : 1
  const avance = suceso?.lineal ? crudo : curvaCambio(crudo)
  /** «Cascada»: cada línea sigue a la de arriba. */
  const avanceDe = (hacia: number): number =>
    enCurso && transicion === 'cascada'
      ? curvaCambio(
          (crudo - RETRASO_CASCADA * Math.max(0, Math.min(3, hacia + 1))) /
            (1 - 3 * RETRASO_CASCADA)
        )
      : avance
  const luzDe = (j: number): number => {
    const { enciende, apaga } = indice.luces[j]!
    const rampa = (desde: number) =>
      indice.luzMs === 0 ? (t >= desde ? 1 : 0) : curvaLuz((t - desde) / indice.luzMs)
    return Math.min(rampa(enciende), 1 - rampa(apaga))
  }
  const enEstrofa = esPorPaginas(transicion) && !ctx.subidaAlSalir

  const corte = destino.a >= 0 ? indice.cortes[destino.a]! : 0
  const retiroDe = (e: number) => {
    const sobra = t - fines[e]! - RETIRADA_MS
    if (sobra < 0) return 1
    return indice.retiradaMs === 0 ? 0 : Math.max(0, 1 - sobra / indice.retiradaMs)
  }
  const enRango = (p: number) => p >= -pasadas && p <= futuras
  const salida: LineaEnPantalla[] = []

  // Ya cantadas de la frase anterior que aún se funden (retirada que se solapa con la entrada siguiente).
  if (enEstrofa) salida.push(...paginaEn(indice, t, luzDe))
  else if (corte > 0 && pasadas > 0) {
    const e = corte - 1
    const factor = retiroDe(e)
    if (factor > 0) {
      const salidaE: Estado = { a: e, ocupado: false }
      for (let j = Math.max(indice.cortes[e]!, e + 1 - pasadas); j <= e; j++) {
        const p = puestoEn(salidaE, j)
        salida.push(
          enPantalla(lineas[j]!, t, fines[j]!, {
            desde: p,
            // Con «Corriente», la primera de la frase ya sube hacia su puesto: se aparta con ella.
            hacia: enCurso && suceso.lineal ? p - 1 : p,
            avance: enCurso && suceso.lineal ? crudo : 1,
            retirada: factor
          })
        )
      }
    }
  }

  const subida = !!ctx.subidaAlSalir
  const bajo = (e: Estado) => (e.ocupado ? e.a - pasadas : e.a + 1 - pasadas)
  const alto = (e: Estado) => e.a + futuras + (subida && !e.ocupado ? 1 : 0)
  const cierre = !destino.ocupado && destino.a >= 0 && indice.cierres[destino.a]
  const factorRetirada = cierre ? retiroDe(destino.a) : 1
  for (
    let j = Math.max(corte, Math.min(bajo(origen), bajo(destino))),
      fin = Math.min(lineas.length - 1, Math.max(alto(origen), alto(destino)));
    j <= fin && !enEstrofa;
    j++
  ) {
    const desde = puestoEn(origen, j, subida)
    const hacia = puestoEn(destino, j, subida)
    if (!enRango(desde) && !enRango(hacia)) continue
    const retirada = cierre && j <= destino.a ? factorRetirada : 1
    if (retirada <= 0) continue
    salida.push(
      enPantalla(lineas[j]!, t, fines[j]!, {
        desde,
        hacia,
        avance: avanceDe(hacia),
        retirada,
        ...(transicion === 'corriente' && !ctx.subidaAlSalir && { luz: luzDe(j) })
      })
    )
  }

  let desde = 0
  let hasta = lineas.length
  while (desde < hasta) {
    const centro = (desde + hasta) >>> 1
    if (lineas[centro]!.inicio_ms <= t) desde = centro + 1
    else hasta = centro
  }
  const previaPos = desde - 1
  const previa = lineas[previaPos]
  const sigLinea = lineas[previaPos + 1]
  const fin = previa ? fines[previaPos]! : 0
  const actual = previa && t < fin ? previa : null
  // Voces a la vez (0360): hay un hueco solo cuando ninguna línea suena, aunque la última en empezar ya acabase.
  const finHueco = previa ? indice.finesMax[previaPos]! : -Infinity
  const espera =
    !actual && t >= finHueco && sigLinea
      ? esperaEn(
          ctx.espera ?? ESPERA_LEGADA,
          sigLinea.espera,
          t,
          previa ? finHueco : null,
          sigLinea.inicio_ms
        )
      : null
  const visibilidad = espera
    ? visibilidadEnHueco(ctx.espera ?? ESPERA_LEGADA, t, espera, indice.retiradaMs)
    : 1
  // En zonas, el silencio que cuenta es el de la canción entera: lo aplica `fotogramasDeZonas`.
  if (visibilidad < 1 && !subida) for (const linea of salida) linea.retirada *= visibilidad
  const aparicion =
    indice.aparicionMs === 0
      ? 1
      : Math.min(1, Math.max(0, (t - (primera.inicio_ms - 4000)) / indice.aparicionMs))

  const niveles = subida
    ? nivelesDeZona(Math.min(indice.cambioMs, NIVELES_ZONA_MS), t, lineas, fines, previaPos)
    : null
  if (niveles) for (const linea of salida) linea.enfasis = niveles.de(linea.id)

  return {
    titulo: null,
    lineas: salida,
    cambio:
      enCurso && !enEstrofa
        ? {
            tipo: transicion,
            inicioMs: suceso!.inicio,
            duracionMs: suceso!.dur,
            avance
          }
        : null,
    aparicion,
    espera,
    esperaAparicion: espera ? (enCurso && suceso!.salida && !enEstrofa ? avance : 1) : 0,
    actual: actual
      ? dibujar(actual, progreso(t, actual.inicio_ms, fin), (p) =>
          progreso(t, p.inicio_ms, p.fin_ms)
        )
      : null,
    siguiente: sigLinea ? dibujar(sigLinea, 0, () => 0) : null,
    claveLineas: salida.map((l) => l.id).join(','),
    ...(subida && { opacidadZona: niveles!.zona }),
    ...(visibilidad < 1 && { visibilidad })
  }
}

const EN_ESPERA: EnfasisLinea = {
  opacidad: ZONA_OPACIDAD_INACTIVA,
  insignia: ZONA_OPACIDAD_INACTIVA,
  relleno: 0
}

/**
 * Opacidades de una zona (ADR 0029 §4 bis y propuesta 040): solo la línea que suena está al 100 %; las
 * demás, también la siguiente de una zona que suena, esperan a `ZONA_OPACIDAD_INACTIVA`. La que entra en los
 * próximos `ZONA_ANTICIPACION_MS` se anuncia cuando ya ocupa el sitio principal: sube a
 * `ZONA_OPACIDAD_ANUNCIADA` y su insignia se enciende y se rellena. Todo cambia lineal en `D` (al instante
 * con 0) y sin saltos. `zona` es el nivel de la línea principal.
 */
function nivelesDeZona(
  cambioMs: number,
  t: number,
  lineas: readonly LineaConInicio[],
  fines: readonly number[],
  previaPos: number
): { zona: number; de: (id: string) => EnfasisLinea } {
  const rampa = (desde: number) =>
    cambioMs === 0 ? (t >= desde ? 1 : 0) : progreso(t, desde, desde + cambioMs)
  const mezcla = (a: number, b: number, x: number) => a + (b - a) * x
  const suena = previaPos >= 0 && t < fines[previaPos]!
  // La línea principal: la que suena o, en un hueco, la próxima. La saliente es la anterior a ella.
  const pos = suena ? previaPos : previaPos + 1
  const principal = lineas[pos]
  const saliente = lineas[pos - 1]
  const finAnterior = pos > 0 ? fines[pos - 1]! : -Infinity
  const propios = new Map<string, EnfasisLinea>()
  if (principal) {
    const anuncio = rampa(Math.max(principal.inicio_ms - ZONA_ANTICIPACION_MS, finAnterior))
    const subida = suena ? rampa(principal.inicio_ms) : 0
    propios.set(principal.id, {
      opacidad: mezcla(mezcla(ZONA_OPACIDAD_INACTIVA, ZONA_OPACIDAD_ANUNCIADA, anuncio), 1, subida),
      insignia: mezcla(mezcla(ZONA_OPACIDAD_INACTIVA, 1, anuncio), 1, subida),
      relleno: Math.max(anuncio, subida)
    })
  }
  if (saliente) {
    const nivel = mezcla(1, ZONA_OPACIDAD_INACTIVA, rampa(finAnterior))
    propios.set(saliente.id, { opacidad: nivel, insignia: nivel, relleno: 1 })
  }
  return {
    zona: (principal && propios.get(principal.id)?.opacidad) ?? ZONA_OPACIDAD_INACTIVA,
    de: (id) => propios.get(id) ?? EN_ESPERA
  }
}

/** La página de una línea en la vista quieta, con las mismas reglas (huecos incluidos si hay tiempos). */
function paginaDe(
  lineas: readonly ElementoLetra[],
  indice: number,
  maximo: number
): { desde: number; hasta: number } {
  let desde = 0
  let hasta = 0
  for (let j = 0; j < lineas.length; j++) {
    const fin = lineas[j - 1]?.fin_ms ?? null
    const { inicio_ms } = lineas[j]!
    const corta = fin !== null && inicio_ms !== null && inicio_ms - fin > RETIRADA_MS
    if (j - desde >= maximo || corta) {
      if (indice < j) break
      desde = j
    }
    hasta = j + 1
  }
  return { desde, hasta }
}

export function fotogramaEstatico(
  letra: ConLineas,
  id: string | null,
  pantalla: Pantalla = PANTALLA_PREDETERMINADA,
  /** Zona sin ninguna línea ya cantada: `activa` es si la línea `id` es suya (si no, se ve como próxima). */
  zona?: { activa: boolean }
): FotogramaLetra {
  const medio = zona && !zona.activa ? 0 : 0.5
  const todas = letra.lineas.filter((l) => l.tipo === 'linea')
  const indice =
    id === null
      ? 0
      : Math.max(
          0,
          todas.findIndex((l) => l.id === id)
        )
  const actual = todas[indice]
  const siguiente = todas[indice + 1]
  const mitad = (actual ? (palabrasVisibles(actual)?.length ?? 0) : 0) * medio
  const pasadas = pasadasEfectivas(pantalla)
  const futuras = pantalla.lineas - 1 - pasadas
  const porMitad = pantalla.transicion === 'mitades' ? lineasPorMitad(pantalla) : null
  const frase =
    esPorPaginas(pantalla.transicion) && !zona
      ? paginaDe(todas, indice, porMitad ? Infinity : pantalla.lineas)
      : null
  // Por mitades: el grupo de la línea y el siguiente (o el anterior, si es el último).
  const grupos = frase && porMitad ? Math.ceil((frase.hasta - frase.desde) / porMitad) : 1
  const primero =
    frase && porMitad
      ? Math.max(0, Math.min(Math.floor((indice - frase.desde) / porMitad), grupos - 2))
      : 0
  const pagina =
    frase && porMitad
      ? {
          desde: frase.desde + primero * porMitad,
          hasta: Math.min(frase.hasta, frase.desde + (primero + 2) * porMitad)
        }
      : frase
  const visibles: LineaEnPantalla[] = []
  for (
    let j = pagina ? pagina.desde : Math.max(0, indice - pasadas);
    j <= (pagina ? pagina.hasta - 1 : Math.min(todas.length - 1, indice + futuras));
    j++
  ) {
    if (!actual) break
    const puesto = j - indice
    const linea = dibujar(
      todas[j]!,
      puesto === 0 ? medio : puesto < 0 ? 1 : 0,
      puesto === 0 ? (_p, i) => progreso(mitad, i, i + 1) : () => (puesto < 0 ? 1 : 0)
    )
    visibles.push({
      ...linea,
      palabras: puesto === 0 ? linea.palabras : null,
      desde: puesto,
      hacia: puesto,
      avance: 1,
      retirada: 1,
      ...(pagina && {
        luz: puesto === 0 ? 1 : 0,
        pagina: {
          orden: j - pagina.desde,
          total: pagina.hasta - pagina.desde,
          ...(porMitad &&
            grupos > 1 && {
              mitad: ((primero + Math.floor((j - pagina.desde) / porMitad)) % 2) as 0 | 1
            })
        }
      }),
      ...(zona && {
        enfasis: zona.activa && puesto === 0 ? { opacidad: 1, insignia: 1, relleno: 1 } : EN_ESPERA
      })
    })
  }
  return {
    titulo: null,
    lineas: visibles,
    cambio: null,
    aparicion: 1,
    espera: null,
    esperaAparicion: 0,
    actual: actual ? dibujar(actual, medio, (_p, i) => progreso(mitad, i, i + 1)) : null,
    siguiente: siguiente ? dibujar(siguiente, 0, () => 0) : null,
    claveLineas: visibles.map((l) => l.id).join(','),
    ...(zona && { opacidadZona: zona.activa ? 1 : ZONA_OPACIDAD_INACTIVA })
  }
}
