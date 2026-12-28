import type { ElementoLetra, Letra } from '@shared/letra'

export type VocesEjemplo = 'uno' | 'duo'

/** Lo que dura una vuelta de la vista previa. */
export const DURACION_LETRA_EJEMPLO_MS = 25_000

type Parte = ElementoLetra['parte']

/** [texto, inicio, fin, quién canta en «Dúo y coro»]. El hueco de 5 s enseña los indicadores de espera. */
const LINEAS: [string, number, number, Parte][] = [
  ['Aquí empieza tu canción', 1500, 4000, undefined],
  ['y la noche se ilumina', 4200, 6700, 'c2'],
  ['Todos cantan a la vez', 6900, 9400, 'todos'],
  ['con las luces encendidas', 14_400, 16_900, undefined],
  ['Una voz responde al fondo', 17_100, 19_600, 'c2'],
  ['y el coro nos acompaña', 19_800, 22_500, 'coro']
]

/** Letra inventada de la vista Estilos: sin reparto, o con dos cantantes, «Todos» y el coro. */
export function letraEjemplo(voces: VocesEjemplo): Letra {
  return {
    origen: 'manual',
    lrclib_id: null,
    offset_ms: 0,
    ...(voces === 'duo'
      ? {
          partes: {
            cantantes: [
              { id: 'c1', nombre: null },
              { id: 'c2', nombre: null }
            ]
          }
        }
      : {}),
    lineas: LINEAS.map(([texto, inicio_ms, fin_ms, parte], i) => ({
      id: `estilo-${i}`,
      tipo: 'linea',
      texto,
      inicio_ms,
      fin_ms,
      palabras: null,
      ...(voces === 'duo' && parte ? { parte } : {})
    }))
  }
}
