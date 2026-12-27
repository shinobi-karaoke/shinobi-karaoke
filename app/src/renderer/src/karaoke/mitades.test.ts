import { describe, expect, it } from 'vitest'
import type { Letra } from '@shared/letra'
import type { Pantalla } from '@shared/pantalla'
import { disponerBloque } from './pantalla'
import { fotogramaEn, fotogramaEstatico } from './render'

const pantalla: Pantalla = { lineas: 6, pasadas: 0, transicion: 'mitades' }
/** Ocho líneas de 2 s seguidas, desde el segundo 5. */
const letra = {
  lineas: Array.from({ length: 8 }, (_, i) => ({
    id: `l${i}`,
    tipo: 'linea',
    texto: `Línea ${i}`,
    inicio_ms: 5000 + i * 2000,
    fin_ms: 7000 + i * 2000,
    palabras: null
  }))
} as unknown as Letra
const en = (t: number) =>
  fotogramaEn(letra, t, { duracionMs: 30_000, titulo: 'T', artista: 'A', pantalla })
const ids = (t: number) => en(t).claveLineas
const sitios = (t: number) =>
  new Map(
    disponerBloque({
      lineas: en(t).lineas,
      alturas: Object.fromEntries(letra.lineas.map((l) => [l.id, 60])),
      pantalla,
      region: { y0Px: 0, altoPx: 1000 },
      cambio: null
    }).lineas.map((l) => [l.id, l.copias[0]!])
  )

describe('estrofa por mitades', () => {
  it('se ven dos grupos de tres y solo se renueva el ya cantado', () => {
    expect(ids(6000)).toBe('l0,l1,l2,l3,l4,l5')
    // Al empezar la cuarta, la primera mitad deja su sitio a la séptima y la octava.
    expect(ids(11_000)).toBe('l0,l1,l2,l3,l4,l5')
    expect(ids(12_000)).toBe('l3,l4,l5,l6,l7')
    // En el último grupo, el ya cantado se queda.
    expect(ids(18_000)).toBe('l3,l4,l5,l6,l7')
  })

  it('las líneas no se mueven y las nuevas ocupan el sitio de las que se van', () => {
    const antes = sitios(6000)
    const despues = sitios(12_000)
    expect(despues.get('l4')!.centroY).toBeCloseTo(antes.get('l4')!.centroY, 5)
    expect(antes.get('l0')!.centroY).toBeLessThan(antes.get('l3')!.centroY)
    expect(despues.get('l6')!.centroY).toBeLessThan(despues.get('l3')!.centroY)
  })

  it('lo que falta por cantar se ve entero, también en una frase corta', () => {
    const s = sitios(6000)
    expect(['l1', 'l2', 'l3', 'l5'].map((id) => s.get(id)!.opacidad)).toEqual([1, 1, 1, 1])
    // Lo ya cantado baja un poco: la que suena sigue destacando.
    expect(sitios(8900).get('l0')!.opacidad).toBeLessThan(1)
  })

  it('una frase corta se ve como una sola página', () => {
    const corta = { lineas: letra.lineas.slice(0, 2) } as Letra
    const f = fotogramaEn(corta, 6000, { duracionMs: 30_000, titulo: '', artista: '', pantalla })
    expect(f.lineas.map((l) => l.pagina?.mitad)).toEqual([undefined, undefined])
  })

  it('la vista quieta enseña el grupo elegido y el siguiente', () => {
    expect(fotogramaEstatico(letra, 'l1', pantalla).claveLineas).toBe('l0,l1,l2,l3,l4,l5')
    expect(fotogramaEstatico(letra, 'l7', pantalla).claveLineas).toBe('l3,l4,l5,l6,l7')
  })
})
