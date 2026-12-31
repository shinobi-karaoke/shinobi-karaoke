import type { Nota } from '@shared/calidad'
import type { ParteCancion } from '@shared/partesCancion'
import type { Seccion } from '@shared/secciones'

/** Textos de «Letra completa, coros de apoyo, nota y partes» (docs/ux/06, literales). */

/** «1:12» desde milisegundos de audio. */
export const minuto = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`
}

export const FALTA = {
  titulo: 'Voz sin letra',
  resumen: (n: number) =>
    n === 1
      ? 'Se canta en 1 sitio que la letra no trae.'
      : `Se canta en ${String(n)} sitios que la letra no trae.`,
  escribir: 'Escribir lo que falta',
  trabajando: (pct: number | null) =>
    pct === null ? 'Escuchando lo que falta…' : `Escuchando lo que falta… ${String(pct)} %`,
  cancelar: 'Cancelar',
  pide: 'La app puede escribir lo que se canta en esos sitios.',
  escuchar: (a: string, b: string) => `Escuchar de ${a} a ${b}`,
  descartarTramo: (a: string, b: string) => `Descartar el tramo de ${a} a ${b}`,
  campo: (a: string) => `Letra oída en ${a}`,
  anadir: 'Añadir',
  coro: 'Como coro',
  descartar: 'Descartar',
  nada: 'No se entendió ninguna palabra.',
  hecho: (n: number) =>
    n === 0
      ? 'Escuchado: no se entendió nada.'
      : n === 1
        ? 'Escuchado: hay 1 propuesta.'
        : `Escuchado: hay ${String(n)} propuestas.`,
  noCabe: 'No cabe entre las líneas de al lado. Ajusta sus tiempos primero.',
  error: 'No se pudo escuchar. La letra sigue como estaba.',
  region: 'Voz sin letra',
  anadida: 'Línea añadida.',
  anadidaCoro: 'Línea añadida al coro.',
  descartada: 'Descartado.'
} as const

export const APOYO = {
  boton: 'Palabras de coro…',
  titulo: 'Palabras de coro',
  ayuda: 'Pulsa las palabras que canta el coro. En ellas sonará la voz original.',
  parentesis: 'Lo que va entre paréntesis',
  ninguna: 'Ninguna',
  todas: 'Con todas las palabras, la línea entera será de coro.',
  aplicar: 'Aplicar',
  cancelar: 'Cancelar',
  solapa: (k: number) => `No puede ser entera de coro: se pisa con la línea ${String(k)}.`,
  anuncio: (n: number) =>
    n === 0
      ? 'Sin palabras de coro.'
      : n === 1
        ? '1 palabra de coro.'
        : `${String(n)} palabras de coro.`,
  sugerencia: (n: number) =>
    n === 1
      ? '1 línea lleva algo entre paréntesis: suele ser un coro.'
      : `${String(n)} líneas llevan algo entre paréntesis: suele ser un coro.`,
  marcar: 'Marcarlo como coro'
} as const

const cuanto = (ms: number): string => {
  if (ms < 60_000) return 'menos de 1 minuto'
  const n = Math.round(ms / 60_000)
  return n === 1 ? '1 minuto' : `${String(n)} minutos`
}

export const NOTA = {
  titulo: 'Nota de calidad',
  ayuda: 'Compara los tiempos con la voz y te dice qué conviene escuchar.',
  nombres: { buena: 'Buena', repasar: 'Para repasar', revisar: 'Para revisar' } satisfies Record<
    Nota,
    string
  >,
  detalle: (nota: Nota, ms: number) =>
    nota === 'buena' ? 'Los tiempos coinciden con la voz.' : `Conviene escuchar ${cuanto(ms)}.`,
  sinSegunda:
    'Calculada solo con la confianza de la sincronía. Con «Escribir la letra desde la voz» sería más fiable.',
  calcular: 'Calcular la nota',
  otra: 'Calcular de nuevo',
  calculando: (pct: number | null) =>
    pct === null ? 'Calculando la nota…' : `Calculando la nota… ${String(pct)} %`,
  cancelar: 'Cancelar',
  caduca: 'La letra ha cambiado desde la última nota.',
  nada: 'Esta letra no tiene líneas que se puedan comparar.',
  error: 'No se pudo calcular la nota.',
  ir: (t: string) => `Escuchar desde ${t}`,
  antes: 'Parece empezar antes de tiempo',
  comprobar: 'Comprueba estas palabras. Puede que solo se oyeran mal.',
  palabra: (escrita: string, oida: string) => `«${escrita}»: se oyó «${oida}»`,
  usar: (oida: string) => `Usar «${oida}»`,
  estaBien: 'Está bien',
  estaBienAria: (escrita: string) => `«${escrita}» está bien escrita`,
  usada: (escrita: string, oida: string) => `«${escrita}» cambiada por «${oida}».`,
  conservada: (escrita: string) => `«${escrita}» se queda como está.`,
  yaNoEsta: 'Esa palabra ya no está en la letra.',
  irPalabra: (t: string, escrita: string) => `Escuchar «${escrita}» en ${t}`,
  mas: (n: number) => `y ${String(n)} más`,
  ocupado: 'Espera a que termine lo que se está escuchando.',
  /** Tarjeta de la Biblioteca (docs/ux/02 · Nota de calidad). */
  tarjeta: (nota: Nota, ms: number) =>
    nota === 'buena'
      ? 'Calidad buena'
      : `${nota === 'repasar' ? 'Para repasar' : 'Para revisar'} · ${cuanto(ms)}`
} as const

export const SECCION = {
  titulo: 'Partes de la canción',
  ayuda: 'Marca dónde empieza cada parte para verlas y saltar a ellas.',
  sugerir: 'Sugerir por los versos repetidos',
  sinRepetir: 'No hay versos que se repitan: marca las partes a mano.',
  hecho: (n: number) => (n === 1 ? '1 parte marcada.' : `${String(n)} partes marcadas.`),
  campo: 'Aquí empieza',
  menu: 'Aquí empieza…',
  ninguna: 'No marca nada',
  nombres: {
    intro: 'Intro',
    estrofa: 'Estrofa',
    estribillo: 'Estribillo',
    puente: 'Puente',
    final: 'Final'
  } satisfies Record<Seccion, string>,
  parte: (p: Pick<ParteCancion, 'seccion' | 'numero'>): string =>
    `${SECCION.nombres[p.seccion]}${p.numero === null ? '' : ` ${String(p.numero)}`}`,
  ir: (parte: string) => `Ir a ${parte}`,
  sinTiempo: 'sin tiempo'
}
