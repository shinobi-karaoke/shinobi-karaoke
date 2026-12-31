import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { letra, linea } from '@shared/__fixtures__'
import { estiloPredeterminado } from '@shared/estilo'
import type { ElementoLetra } from '@shared/letra'
import { PantallaLetra } from './PantallaLetra'

const pintar = (l: ElementoLetra, barrido = true) =>
  render(
    <PantallaLetra
      letra={letra([l, linea('b', 'Cantan al viento', 9000)])}
      estilo={estiloPredeterminado()}
      titulo="Inventada"
      artista="Shinobi"
      duracionMs={30_000}
      reproduciendo={false}
      idEstatico="a"
      barrido={barrido}
    />
  ).container

const base = { ...linea('a', 'Nubes de sal', 2000), palabras_coro: [[1, 3]] as [number, number][] }
const apoyos = (c: ParentNode) =>
  Array.from(c.querySelectorAll('[data-apoyo]'), (n) => n.firstChild?.textContent)

it('palabras de coro sin tiempos por palabra: un solo barrido, con paréntesis y sin zonas', () => {
  const c = pintar(base)
  const l = c.querySelector('[data-linea=a]')!
  expect(l.querySelectorAll('[data-barrido]')).toHaveLength(1)
  expect(l.querySelector('[data-barrido]')!.firstChild).toHaveTextContent('Nubes (de sal)')
  // La base y la capa resaltada.
  expect(l.querySelectorAll('[data-apoyo]')).toHaveLength(4)
  expect(c.querySelector('[data-insignia]')).toBeNull()
  expect((c.firstElementChild as HTMLElement).style.getPropertyValue('--k-apoyo')).not.toBe('')
})

it('con tiempos por palabra, cada una con su barrido', () => {
  const palabras = ['Nubes', 'de', 'sal'].map((texto, i) => ({
    texto,
    inicio_ms: 2000 + i * 500,
    fin_ms: 2500 + i * 500
  }))
  const l = pintar({ ...base, palabras, origen_palabras: 'auto' }).querySelector('[data-linea=a]')!
  expect(l.querySelectorAll('[data-barrido]')).toHaveLength(3)
  expect(l.querySelectorAll('[data-apoyo]')).toHaveLength(2)
  expect(l.querySelectorAll('[data-barrido]')[1]!.firstChild).toHaveTextContent('(de')
})

it('en Letra lista también se distinguen; sin marcas no cambia nada', () => {
  expect(apoyos(pintar(base, false).querySelector('[data-linea=a]')!)).toEqual(['(de', 'sal)'])
  const c = pintar(linea('a', 'Nubes de sal', 2000))
  expect(c.querySelector('[data-apoyo]')).toBeNull()
  expect((c.firstElementChild as HTMLElement).style.getPropertyValue('--k-apoyo')).toBe('')
})
