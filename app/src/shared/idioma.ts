/**
 * Detección del idioma de una letra (ADR 0028 §3.3): proporción de palabras vacías
 * frecuentes de cada idioma y caracteres propios. Pura. Devuelve `es`, `en`, `pt` o `null`.
 */

/** Idiomas que admiten las funciones de voz: sincronizar y transcribir (ADR 0047 §6). */
export const IDIOMAS_VOZ = ['es', 'en', 'pt'] as const
export type IdiomaVoz = (typeof IDIOMAS_VOZ)[number]

const VACIAS_ES = new Set(
  'el la los las un una unos unas de del y o que en con por para no me te se mi tu su lo al es soy eres estoy está como pero si ya más muy yo tú él ella nos le cuando donde hay sin sobre'.split(
    ' '
  )
)
const VACIAS_EN = new Set(
  "the a an and or of to in on at is are was were be i you he she it we they my your his her our their me him us them this that with for not but so do don't just all can will".split(
    ' '
  )
)

/** Solo palabras que no existen en español: las comunes («de», «que», «se»…) no distinguen. */
const VACIAS_PT = new Set(
  'não você vocês eu meu minha meus minhas um uma com pra seu sua em do da dos das na ao é são mais mas também ele isso isto quem muito foi estou nem só até pelo pela quando tem vou'.split(
    ' '
  )
)
/** Palabras vacías que el español comparte con el portugués. */
const COMUNES_ES_PT = new Set('de que o a no para me te se como la lo es tu por'.split(' '))

/** Mínimo de palabras reconocidas y ventaja sobre el otro idioma para decidir. */
const MINIMO_PALABRAS = 4
const VENTAJA = 1.5

export function detectarIdioma(entrada: string | readonly { texto: string }[]): IdiomaVoz | null {
  const texto = typeof entrada === 'string' ? entrada : entrada.map((l) => l.texto).join('\n')
  const palabras = texto.toLowerCase().match(/[a-záéíóúüñãõçâêôà']+/g) ?? []
  if (palabras.length === 0) return null
  let es = 0
  let en = 0
  let pt = 0
  /** Español sin las palabras que comparte con el portugués. */
  let soloEs = 0
  for (const p of palabras) {
    if (VACIAS_ES.has(p)) es++
    if (VACIAS_ES.has(p) && !COMUNES_ES_PT.has(p)) soloEs++
    if (VACIAS_PT.has(p)) pt++
    if (VACIAS_EN.has(p)) en++
  }
  // Caracteres propios del español: ñ, vocales con tilde, ¿ y ¡.
  es += (texto.match(/[ñáéíóú¿¡]/gi) ?? []).length
  soloEs += (texto.match(/[ñ¿¡]/gi) ?? []).length
  pt += (texto.match(/[ãõçâêôà]/gi) ?? []).length
  if (pt >= MINIMO_PALABRAS && pt >= soloEs * VENTAJA && pt >= en * VENTAJA) return 'pt'
  if (es + en < MINIMO_PALABRAS) return null
  if (es >= en * VENTAJA && es > 0) return 'es'
  if (en >= es * VENTAJA && en > 0) return 'en'
  return null
}

const VACIAS: Record<IdiomaVoz, ReadonlySet<string>> = {
  es: VACIAS_ES,
  en: VACIAS_EN,
  pt: new Set([...VACIAS_PT, ...COMUNES_ES_PT])
}
const PROPIOS: Record<IdiomaVoz, RegExp> = {
  es: /[ñáéíóú¿¡]/gi,
  en: /(?!)/g,
  pt: /[ãõçâêôà]/gi
}

/** Idioma de una línea suelta en una canción que mezcla varios: el principal salvo que otro gane claro. */
export function idiomaDeLinea(texto: string, principal: IdiomaVoz): IdiomaVoz {
  const palabras = texto.toLowerCase().match(/[a-záéíóúüñãõçâêôà']+/g) ?? []
  const puntos = (i: IdiomaVoz): number =>
    palabras.filter((p) => VACIAS[i].has(p)).length + (texto.match(PROPIOS[i]) ?? []).length
  let mejor = principal
  let maximo = puntos(principal)
  for (const i of IDIOMAS_VOZ) {
    const n = puntos(i)
    if (n > maximo) {
      mejor = i
      maximo = n
    }
  }
  return mejor
}
