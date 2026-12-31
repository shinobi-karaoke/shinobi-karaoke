import type { MetodoEleccion } from '@shared/cancion'

/** Textos de la vista Letra para la preparación desatendida (docs/ux/05 · 0.2.2 · Feature 5, `let.prep.*`). */
export const LP = {
  elegida:
    'Elegimos esta letra por ti: es la coincidencia exacta de LRCLIB y coincide con tu audio.',
  /** `let.prep.elegida.sinComprobar`: lo que va entre `inicio` y `fin` sale en negrita. */
  elegidaSinComprobar: {
    inicio: 'Elegimos esta letra por ti: es la coincidencia exacta de LRCLIB, pero ',
    negrita: 'no hemos podido comprobarla con tu audio',
    fin: '. Pasa a menudo y no quiere decir que esté mal: al revisarla, fíjate en que vaya a tiempo con la voz.'
  },
  elegidaCorregida: (d: string, adelantada: boolean): string =>
    `Elegimos esta letra por ti: es la coincidencia exacta de LRCLIB. Iba ${d} s ${adelantada ? 'adelantada' : 'atrasada'} y la hemos corregido.`,
  elegidaOida: 'Elegimos esta letra por ti: es la que más se parece a lo que se oye en tu audio.',
  elegidaAlineada: 'Elegimos esta letra por ti: es la que mejor encaja con la voz de tu audio.',
  elegidaLocal: 'Elegimos por ti la letra que estaba junto a tu archivo: coincide con tu audio.',
  /** `let.prep.elegida.sinTiempos`. */
  sinTiempos: 'No hemos podido comprobar sus tiempos: al revisarla, fíjate en que vaya con la voz.',
  /** `prog.prep.r1.letra`, variantes de ADR 0051. */
  corta: {
    oida: 'Letra de LRCLIB, la que más se parece a lo que se oye.',
    alineada: 'Letra de LRCLIB, la que mejor encaja con la voz.',
    local: 'Letra del archivo que estaba junto al audio.'
  },
  localOrigen: 'Junto a tu archivo',
  verOtras: 'Ver otras candidatas',
  cerrarAviso: 'Cerrar aviso',
  actual: 'Letra actual',
  elige: 'Elige la letra.',
  eligeCuerpo: (motivo: string): string => `No la elegimos por ti porque ${motivo}.`,
  motivo: {
    varias: 'hay varias versiones que coinciden con tu audio',
    sinArtista: 'falta el artista de la canción: escríbelo arriba y vuelve a buscar, o elige tú',
    sinExacta:
      'aunque alguna encaja con tu audio, ninguna coincide a la vez en título, artista y duración con tu canción',
    duda: 'no está claro que coincida con tu audio',
    limitada:
      'no podemos comprobarlas con tu audio: la voz casi no tiene pausas o las letras no marcan dónde acaba cada línea',
    noCoincide: 'ninguna coincide con tu audio',
    soloTexto: 'solo hay letras sin sincronizar',
    sinComprobar: 'no pudimos comprobarla con tu audio',
    noSeOye: 'ninguna se parece a lo que se oye en tu audio',
    noEncaja: 'ninguna encaja con la voz de tu audio'
  },
  continuando: 'Terminando de preparar la canción…'
} as const

export type MotivoElige = Exclude<keyof typeof LP.motivo, 'sinArtista' | 'limitada'>

export interface ComoSeEligio {
  metodo?: MetodoEleccion | undefined
  /** Es el `.lrc` que estaba junto al audio. */
  local?: boolean | undefined
  sinComprobar?: boolean | undefined
}

/**
 * Texto de una letra elegida por lo que se oye o que estaba junto al archivo (ADR 0051); `null` = la de
 * siempre, elegida por sus tiempos en LRCLIB. `corta`: la del progreso y la del editor.
 */
export function textoComoSeEligio(e: ComoSeEligio, corta = false): string | null {
  const textos = corta
    ? LP.corta
    : { oida: LP.elegidaOida, alineada: LP.elegidaAlineada, local: LP.elegidaLocal }
  const texto = e.local ? textos.local : e.metodo ? textos[e.metodo] : null
  if (texto === null || !e.sinComprobar) return texto
  // Sin comprobar no se dice que coincide.
  const base = e.local && !corta ? 'Elegimos por ti la letra que estaba junto a tu archivo.' : texto
  return `${base} ${LP.sinTiempos}`
}

/**
 * Motivo de «Elige la letra» (`let.prep.motivo.*`). `sinArtista` tiene prioridad cuando el artista está vacío
 * y se deduce aquí (no se guarda en `busqueda.no_elige`: el artista puede escribirse después). `sinExacta`
 * dice «aunque alguna encaja con tu audio» solo si se sabe que alguna encaja (`algunaEncaja === true`).
 */
export function motivoElige(
  noElige: MotivoElige | null | undefined,
  {
    artistaVacio,
    algunaEncaja,
    limitada = false
  }: { artistaVacio: boolean; algunaEncaja: boolean; limitada?: boolean }
): string {
  if (artistaVacio) return LP.motivo.sinArtista
  if (noElige === 'sinExacta' && !algunaEncaja) {
    return 'ninguna coincide a la vez en título, artista y duración con tu canción'
  }
  // `duda` con el mejor candidato `dudosa` por una limitación: el motivo dice por qué (spec 05, F4).
  if ((noElige ?? 'duda') === 'duda' && limitada) return LP.motivo.limitada
  return LP.motivo[noElige ?? 'duda']
}
