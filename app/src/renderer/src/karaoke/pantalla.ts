import { pasadasEfectivas, type Pantalla } from '@shared/pantalla'
import type { CambioEnCurso, LineaEnPantalla } from './render'

/*
 * Del modelo de puestos (render.ts) a píxeles (ADR 0022 §3). Puro: las alturas de las líneas
 * (su caja a tamaño S) las inyecta quien las mide; aquí no hay DOM.
 */

const OPACIDAD_PUESTO: Record<number, number> = {
  [-2]: 0.4,
  [-1]: 0.55,
  0: 1,
  1: 1,
  2: 0.8,
  3: 0.65,
  4: 0.55,
  5: 0.5,
  6: 0.45
}
const SEPARACION_JUNTO_ACTIVA = 0.6
const SEPARACION_ENTRE_DEMAS = 0.25
const INTERLINEA = 1.2
/** «Estrofa quieta»: la página va centrada, con sitio encima para la cuenta. */
const ESCALA_PAGINA = 0.9
const SEPARACION_PAGINA = 0.35
const CENTRO_PAGINA = 0.53
const ALTO_PAGINA = 0.66
/** Una línea sin luz: su tamaño en «Corriente» y su opacidad en «Estrofa quieta». */
const ESCALA_SIN_LUZ = 0.7
const OPACIDAD_SIN_LUZ = 0.75
const ANCLA_DOS_LINEAS = 0.45
const CENTRO_BLOQUE = 0.47
const LIMITE_SUPERIOR = 0.1
const LIMITE_INFERIOR = 0.86
const BARRA_SOBRE_ANCLA = 0.9
const FILA_SOBRE_RENGLON = 0.9

export interface Region {
  y0Px: number
  altoPx: number
}

export function escalaDePuesto(puesto: number): number {
  return puesto === 0 ? 1 : puesto === 1 ? 0.7 : 0.6
}

/** Opacidad objetivo de un puesto; 0 fuera de [−P, F] (puestos «de paso»). */
export function objetivoOpacidad(puesto: number, pasadas: number, futuras: number): number {
  if (puesto < -pasadas || puesto > futuras) return 0
  return OPACIDAD_PUESTO[puesto] ?? 0
}

/**
 * Tamaño de la línea activa: `máx(32 px, 7,5 % del alto)`. No depende del número de líneas. La vista
 * previa del editor pasa `minimoPx = 0`: es el fotograma del reproductor reducido (spec 06).
 */
export function tamanoActiva(altoPx: number, minimoPx = 32): number {
  return Math.max(minimoPx, 0.075 * altoPx)
}

/** Ancla (y del centro de la activa): bloque de líneas de un renglón centrado en el 47 %; 45 % con 2 líneas. */
export function anclaDeBloque(pantalla: Pantalla, region: Region, tamano: number): number {
  if (pantalla.lineas === 2) return region.y0Px + ANCLA_DOS_LINEAS * region.altoPx
  const pasadas = pasadasEfectivas(pantalla)
  const futuras = pantalla.lineas - 1 - pasadas
  const caja = (puesto: number) => INTERLINEA * escalaDePuesto(puesto) * tamano
  const separacion = (k: number) =>
    (k === 1 ? SEPARACION_JUNTO_ACTIVA : SEPARACION_ENTRE_DEMAS) * tamano
  let encima = 0
  for (let k = 1; k <= pasadas; k++) encima += separacion(k) + caja(-k)
  let debajo = 0
  for (let k = 1; k <= futuras; k++) debajo += separacion(k) + caja(k)
  return region.y0Px + CENTRO_BLOQUE * region.altoPx + (encima - debajo) / 2
}

interface Colocada {
  centro: number
  escala: number
  opacidad: number
  gris: number
  dibujar: boolean
}

type Posicion = 'desde' | 'hacia'

/** Apila las líneas de un instante en reposo: la activa en el ancla y el resto hacia fuera. */
function apilar(
  lineas: readonly LineaEnPantalla[],
  cual: Posicion,
  altura: (id: string) => number,
  ctx: {
    ancla: number
    tamano: number
    pasadas: number
    futuras: number
    region: Region
    limites: readonly [number, number]
  }
): Map<string, Colocada> {
  const { ancla, tamano, pasadas, futuras, region, limites } = ctx
  const porPuesto = new Map(lineas.map((l) => [l[cual], l]))
  const puestos = [...porPuesto.keys()]
  const activa = porPuesto.get(0)
  const mitadActiva = (activa ? altura(activa.id) : INTERLINEA * tamano) / 2
  const resultado = new Map<string, Colocada>()
  const colocar = (linea: LineaEnPantalla, centro: number) => {
    const puesto = linea[cual]
    resultado.set(linea.id, {
      centro,
      escala: escalaDePuesto(puesto),
      opacidad: objetivoOpacidad(puesto, pasadas, futuras),
      gris: puesto < 0 ? 1 : 0,
      dibujar: true
    })
  }
  if (activa) colocar(activa, ancla)
  const limiteBajo = region.y0Px + limites[1] * region.altoPx
  const limiteAlto = region.y0Px + limites[0] * region.altoPx
  for (const signo of [1, -1]) {
    let borde = ancla + signo * mitadActiva
    let cortado = false
    const ordenados = puestos.filter((p) => p * signo > 0).sort((a, b) => signo * (a - b))
    ordenados.forEach((puesto, orden) => {
      const linea = porPuesto.get(puesto)!
      const alto = altura(linea.id) * escalaDePuesto(puesto)
      const separacion = (orden === 0 ? SEPARACION_JUNTO_ACTIVA : SEPARACION_ENTRE_DEMAS) * tamano
      const centro = borde + signo * (separacion + alto / 2)
      borde = centro + signo * (alto / 2)
      colocar(linea, centro)
      // Nunca se dibuja una línea cortada, ni las que van detrás.
      if (signo > 0 ? borde > limiteBajo : borde < limiteAlto) cortado = true
      if (cortado) resultado.get(linea.id)!.dibujar = false
    })
  }
  return resultado
}

export interface CopiaDispuesta {
  rol: 'unica'
  /** Centro en píxeles de la ventana (ya con `y0Px`). */
  centroY: number
  escala: number
  /** Ya con suelo de contraste, retirada y aparición. */
  opacidad: number
  /** 0–1: mezcla hacia el gris de la letra. */
  mezclaGris: number
  dibujar: boolean
}

export interface LineaDispuesta {
  id: string
  copias: CopiaDispuesta[]
}

export interface BloqueDispuesto {
  ancla: number
  /** Tamaño de la línea activa en píxeles. */
  tamano: number
  lineas: LineaDispuesta[]
  /** Posiciones de los indicadores de espera, relativas al ancla (no dependen de N ni de P). */
  indicadores: { barraY: number; cuentaY: number; puntosY: number; filaY?: number }
}

export interface EntradaBloque {
  lineas: readonly LineaEnPantalla[]
  /** Alto de la caja de cada línea a tamaño S (renglones × 1,2 × S), por id. */
  alturas: Readonly<Record<string, number>>
  pantalla: Pantalla
  /** Zona donde se dispone el bloque. En 0.2.2, siempre toda la pantalla. */
  region: Region
  /** Alto de la pantalla entera para calcular S; ausente = el de la región. */
  altoPantallaPx?: number
  /** Mínimo de S en píxeles (32 en pantallas reales, 0 en la vista previa del editor). */
  minimoTamanoPx?: number
  cambio: Pick<CambioEnCurso, 'tipo'> | null
  /** Factor 0–1 del fundido de aparición del bloque (1 si no aplica). */
  aparicion?: number
  /** Opacidad mínima por puesto (`suelosDeOpacidad`). */
  suelos?: Readonly<Record<number, number>>
  /**
   * Solo zonas (ADR 0029 §4 bis): `S` ya calculado para la zona, ancla propia, límites de la región
   * (en fracciones de su alto; 10 %–86 % si faltan) y opacidad de la zona, que multiplica la de los
   * puestos antes del suelo de contraste.
   */
  tamanoPx?: number
  ancla?: number
  limites?: readonly [number, number]
  opacidadZona?: number
}

const mezclar = (a: number, b: number, t: number) => a + (b - a) * t

interface OpcionesPagina {
  tamano: number
  region: Region
  limites: readonly [number, number]
  altura(id: string): number
  suelos: Readonly<Record<number, number>>
  aparicion: number
  /** «Por mitades»: lo que falta por cantar se lee entero, sin atenuar. */
  porCantarEntera: boolean
}

/** Una línea quieta: solo cambian la luz y, un poco, el tamaño. */
function enSuSitio(
  l: LineaEnPantalla,
  centroY: number,
  cabe: number,
  o: OpcionesPagina
): LineaDispuesta {
  const luz = l.luz ?? 0
  const cantada = l.progreso >= 1
  const sinLuz =
    o.porCantarEntera && !cantada ? 1 : Math.max(OPACIDAD_SIN_LUZ, o.suelos[cantada ? -1 : 1] ?? 0)
  const opacidad = mezclar(sinLuz, 1, luz) * l.retirada * o.aparicion
  return {
    id: l.id,
    copias: [
      {
        rol: 'unica',
        centroY,
        escala: mezclar(ESCALA_PAGINA, 1, luz) * cabe,
        opacidad,
        mezclaGris: cantada ? 1 - luz : 0,
        dibujar: opacidad > 0
      }
    ]
  }
}

/** «Por mitades»: cada mitad crece desde el centro, así que renovar una no mueve la otra. */
function disponerMitades(lineas: readonly LineaEnPantalla[], o: OpcionesPagina): BloqueDispuesto {
  const centro = o.region.y0Px + CENTRO_PAGINA * o.region.altoPx
  const separacion = SEPARACION_PAGINA * o.tamano
  const sitios = new Map<string, LineaDispuesta>()
  let arriba = centro
  // Mientras una mitad se renueva hay tres grupos, pero nunca dos a la vez en el mismo lado.
  for (const lado of [0, 1] as const) {
    const suyas = lineas.filter((l) => l.pagina?.mitad === lado)
    if (suyas.length === 0) continue
    const altos = suyas.map((l) => o.altura(l.id) * ESCALA_PAGINA)
    const total = altos.reduce((s, a) => s + a + separacion, 0) - separacion / 2
    const cabe = Math.min(1, (ALTO_PAGINA * o.region.altoPx) / 2 / total)
    let y = lado === 0 ? centro - total * cabe : centro + (separacion / 2) * cabe
    if (lado === 0) arriba = y
    suyas.forEach((l, i) => {
      const alto = altos[i]! * cabe
      sitios.set(l.id, enSuSitio(l, y + alto / 2, cabe, o))
      y += alto + separacion * cabe
    })
  }
  return {
    ancla: centro,
    tamano: o.tamano,
    lineas: lineas.map((l) => sitios.get(l.id)!),
    indicadores: {
      barraY: arriba - 0.45 * o.tamano,
      puntosY: arriba - 0.85 * o.tamano,
      cuentaY: arriba - 1.6 * o.tamano
    }
  }
}

/** «Estrofa quieta»: todas en su sitio; solo cambian la luz y, un poco, el tamaño. */
function disponerPagina(lineas: readonly LineaEnPantalla[], o: OpcionesPagina): BloqueDispuesto {
  if (lineas.some((l) => l.pagina?.mitad !== undefined)) return disponerMitades(lineas, o)
  const altos = lineas.map((l) => o.altura(l.id) * ESCALA_PAGINA)
  const total =
    altos.reduce((s, a) => s + a, 0) + SEPARACION_PAGINA * o.tamano * (lineas.length - 1)
  // Si no cabe (muchas líneas o muchos renglones), se reduce entera: nunca se corta una línea.
  const cabe = Math.min(1, (ALTO_PAGINA * o.region.altoPx) / total)
  const centro = o.region.y0Px + CENTRO_PAGINA * o.region.altoPx
  const arriba = centro - (total * cabe) / 2
  let y = arriba
  const dispuestas = lineas.map((l, i): LineaDispuesta => {
    const alto = altos[i]! * cabe
    const centroY = y + alto / 2
    y += alto + SEPARACION_PAGINA * o.tamano * cabe
    return enSuSitio(l, centroY, cabe, o)
  })
  return {
    ancla: centro,
    tamano: o.tamano,
    lineas: dispuestas,
    indicadores: {
      barraY: arriba - 0.45 * o.tamano,
      puntosY: arriba - 0.85 * o.tamano,
      cuentaY: arriba - 1.6 * o.tamano
    }
  }
}

export function disponerBloque(entrada: EntradaBloque): BloqueDispuesto {
  const { lineas, alturas, pantalla, region, suelos = {}, aparicion = 1 } = entrada
  const tamano =
    entrada.tamanoPx ??
    tamanoActiva(entrada.altoPantallaPx ?? region.altoPx, entrada.minimoTamanoPx)
  const pasadas = pasadasEfectivas(pantalla)
  const futuras = pantalla.lineas - 1 - pasadas
  const ancla = entrada.ancla ?? anclaDeBloque(pantalla, region, tamano)
  const limites = entrada.limites ?? ([LIMITE_SUPERIOR, LIMITE_INFERIOR] as const)
  const zona = entrada.opacidadZona ?? 1
  const ctx = { ancla, tamano, pasadas, futuras, region, limites }
  const altura = (id: string) => alturas[id] ?? INTERLINEA * tamano
  const origen = apilar(lineas, 'desde', altura, ctx)
  const destino = apilar(lineas, 'hacia', altura, ctx)
  // El suelo es de un puesto: una línea que se va (objetivo 0) sigue llegando a 0.
  const conSuelo = (c: Colocada, puesto: number, nivel: number) =>
    c.opacidad > 0 ? Math.max(c.opacidad * nivel, suelos[puesto] ?? 0) : 0
  if (lineas[0]?.pagina) {
    return disponerPagina(lineas, {
      tamano,
      region,
      limites,
      altura,
      suelos,
      aparicion,
      porCantarEntera: pantalla.transicion === 'mitades'
    })
  }

  const resultado = lineas.map((linea): LineaDispuesta => {
    const a = origen.get(linea.id)!
    const b = destino.get(linea.id)!
    const nivel = linea.enfasis?.opacidad ?? zona
    const oa = conSuelo(a, linea.desde, nivel)
    const ob = conSuelo(b, linea.hacia, nivel)
    const factor = linea.retirada * aparicion
    const x = linea.avance
    // Una línea que deja de caber (o vuelve a caber) se funde con el avance.
    const visible = mezclar(a.dibujar ? 1 : 0, b.dibujar ? 1 : 0, x)
    // Con luz propia, el tamaño y el brillo no siguen al puesto: la que suena sigue grande mientras sube.
    const { luz } = linea
    const apagada = (c: Colocada, puesto: number) =>
      conSuelo(
        { ...c, opacidad: Math.min(c.opacidad, 0.9 - 0.1 * Math.abs(puesto)) },
        puesto,
        nivel
      )
    const base =
      luz === undefined
        ? mezclar(oa, ob, x)
        : mezclar(mezclar(apagada(a, linea.desde), apagada(b, linea.hacia), x), 1, luz)
    const escala = (c: Colocada, puesto: number) => (puesto === 0 ? ESCALA_SIN_LUZ : c.escala)
    const opacidad = base * visible * factor
    return {
      id: linea.id,
      copias: [
        {
          rol: 'unica',
          centroY: mezclar(a.centro, b.centro, x),
          escala:
            luz === undefined
              ? mezclar(a.escala, b.escala, x)
              : mezclar(mezclar(escala(a, linea.desde), escala(b, linea.hacia), x), 1, luz),
          opacidad,
          mezclaGris:
            luz === undefined ? mezclar(a.gris, b.gris, x) : linea.progreso >= 1 ? 1 - luz : 0,
          dibujar: (a.dibujar || b.dibujar) && opacidad > 0
        }
      ]
    }
  })

  const proxima = lineas.find((l) => l.hacia === 0)
  return {
    ancla,
    tamano,
    lineas: resultado,
    indicadores: {
      barraY: ancla - BARRA_SOBRE_ANCLA * tamano,
      cuentaY: ancla,
      // A mitad del hueco entre la caja de la activa y la de la +1 (spec, revisión de capturas).
      puntosY: ancla + (INTERLINEA / 2 + SEPARACION_JUNTO_ACTIVA / 2) * tamano,
      // Zonas: una fila a 0,9 S sobre el centro del primer renglón de la próxima, nunca sobre su texto.
      ...(entrada.tamanoPx !== undefined && {
        filaY:
          ancla -
          altura(proxima?.id ?? '') / 2 +
          (INTERLINEA * tamano) / 2 -
          FILA_SOBRE_RENGLON * tamano
      })
    }
  }
}
