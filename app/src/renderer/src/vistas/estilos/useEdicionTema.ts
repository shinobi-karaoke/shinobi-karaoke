import { useCallback, useState } from 'react'
import type { Estilo } from '@shared/estilo'
import type { TemaCatalogo } from '../../temas/useCatalogoTemas'
import type { AccionEditor, BorradorTema } from '../editor/estado'

/** Cambios seguidos del mismo control que cuentan como un solo paso (como en el editor). */
const VENTANA_GRUPO_MS = 1000
const MAX_PASOS = 100

interface Historial {
  borrador: BorradorTema | null
  pasado: Estilo[]
  futuro: Estilo[]
  clave: string
  en: number
}
const VACIO: Historial = { borrador: null, pasado: [], futuro: [], clave: '', en: 0 }

const desdeTema = (t: TemaCatalogo): BorradorTema => ({
  temaId: t.id,
  nombre: t.nombre,
  revision: t.revision,
  base: t.estilo,
  estilo: t.estilo
})

/**
 * Borrador del tema abierto en Estilos, con su historial. Entiende las acciones del borrador del
 * editor (`estilo_borrador` y `salir_borrador`), así que el panel y sus diálogos son los mismos.
 */
export function useEdicionTema(tema: TemaCatalogo | null) {
  const [h, setH] = useState<Historial>(VACIO)
  const propio = tema !== null && h.borrador?.temaId === tema.id
  const borrador = tema && (propio ? h.borrador : desdeTema(tema))

  const despachar = useCallback(
    (a: AccionEditor): void => {
      if (a.tipo === 'salir_borrador') setH(VACIO)
      else if (a.tipo === 'estilo_borrador' && tema) {
        setH((actual) => {
          const previo = actual.borrador?.temaId === tema.id ? actual : VACIO
          const b = previo.borrador ?? desdeTema(tema)
          if (JSON.stringify(b.estilo) === JSON.stringify(a.estilo)) return actual
          const agrupa =
            previo.pasado.length > 0 &&
            previo.clave === a.clave &&
            (a.agruparGesto || a.ahora - previo.en < VENTANA_GRUPO_MS)
          return {
            borrador: { ...b, estilo: a.estilo },
            pasado: agrupa ? previo.pasado : [...previo.pasado, b.estilo].slice(-MAX_PASOS),
            futuro: [],
            clave: a.clave,
            en: a.ahora
          }
        })
      }
    },
    [tema]
  )

  const deshacer = useCallback(() => {
    setH((e) => {
      const estilo = e.pasado.at(-1)
      if (!e.borrador || !estilo) return e
      return {
        borrador: { ...e.borrador, estilo },
        pasado: e.pasado.slice(0, -1),
        futuro: [e.borrador.estilo, ...e.futuro],
        clave: '',
        en: 0
      }
    })
  }, [])
  const rehacer = useCallback(() => {
    setH((e) => {
      const [estilo, ...futuro] = e.futuro
      if (!e.borrador || !estilo) return e
      return {
        borrador: { ...e.borrador, estilo },
        pasado: [...e.pasado, e.borrador.estilo],
        futuro,
        clave: '',
        en: 0
      }
    })
  }, [])

  return {
    borrador,
    despachar,
    deshacer,
    rehacer,
    puedeDeshacer: propio && h.pasado.length > 0,
    puedeRehacer: propio && h.futuro.length > 0
  }
}
