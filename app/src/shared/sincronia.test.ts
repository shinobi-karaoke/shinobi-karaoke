import { describe, expect, it } from 'vitest'
import { idiomaDeLinea } from './idioma'
import { palabrasVisibles, validarInvariantesLetra, type ElementoLetra, type Letra } from './letra'
import {
  aplicarSincronia,
  lineasParaSincronizar,
  peticionLineas,
  type LineaAlineada
} from './sincronia'

const linea = (id: string, texto: string, extra: Partial<ElementoLetra> = {}): ElementoLetra => ({
  id,
  tipo: 'linea',
  texto,
  inicio_ms: null,
  fin_ms: null,
  palabras: null,
  ...extra
})
const letra = (lineas: ElementoLetra[], offset_ms = 0): Letra =>
  ({ origen: 'manual', lrclib_id: null, offset_ms, lineas }) as Letra
/** Palabras de 300 ms seguidas desde `inicio`. */
const oida = (id: string, inicio: number, n: number, confianza = 0.8): LineaAlineada => ({
  id,
  inicio_ms: inicio,
  fin_ms: inicio + n * 300 + 100,
  confianza,
  palabras: Array.from({ length: n }, (_, i) => ({
    inicio_ms: inicio + i * 300,
    fin_ms: inicio + i * 300 + 280,
    confianza
  }))
})
const O = { duracionMs: 60_000 }

describe('peticionLineas', () => {
  it('omite pausas y líneas vacías, y solo cambia de idioma si la canción los mezcla', () => {
    const l = [
      linea('a', 'Yo soy el que no te olvida'),
      linea('b', 'and you will never be the same'),
      { ...linea('p', ''), tipo: 'pausa' as const }
    ]
    expect(peticionLineas(l, 'es', false).map((x) => [x.id, x.idioma])).toEqual([
      ['a', 'es'],
      ['b', 'es']
    ])
    expect(peticionLineas(l, 'es', true).map((x) => x.idioma)).toEqual(['es', 'en'])
  })
  it('una línea sin pistas se queda con el principal', () => {
    expect(idiomaDeLinea('Assassins!', 'es')).toBe('es')
    expect(idiomaDeLinea('você não vai', 'es')).toBe('pt')
  })
})

describe('aplicarSincronia', () => {
  it('pone inicio, fin y palabras a una letra sin tiempos, en tiempo de letra', () => {
    const r = aplicarSincronia(
      letra([linea('a', 'hola luna'), linea('b', 'ven aquí ya')], 200),
      [oida('a', 1200, 2), oida('b', 3200, 3)],
      O
    )
    expect(r.cambiadas).toEqual(['a', 'b'])
    const [a, b] = r.letra.lineas
    expect(a).toMatchObject({
      inicio_ms: 1000,
      fin_ms: 1700,
      origen_fin: 'alineacion',
      origen_palabras: 'auto',
      alineacion: { confianza: 0.8 }
    })
    expect(palabrasVisibles(a!)?.map((p) => p.inicio_ms)).toEqual([1000, 1300])
    expect(b!.inicio_ms).toBe(3000)
    expect(validarInvariantesLetra(r.letra.lineas)).toEqual([])
  })

  it('respeta las palabras y los fines hechos a mano', () => {
    const manual = linea('a', 'hola', {
      inicio_ms: 500,
      fin_ms: 900,
      palabras: [{ texto: 'hola', inicio_ms: 500, fin_ms: 900 }],
      origen_palabras: 'manual'
    })
    const conFin = linea('b', 'luna', { inicio_ms: 2000, fin_ms: 5000 })
    const r = aplicarSincronia(letra([manual, conFin]), [oida('a', 700, 1), oida('b', 2100, 1)], O)
    expect(r.letra.lineas[0]).toEqual(manual)
    expect(r.letra.lineas[1]).toMatchObject({ inicio_ms: 2100, fin_ms: 5000 })
    expect(r.letra.lineas[1]!.origen_fin).toBeUndefined()
    expect(r.respetadas).toBe(1)
  })

  it('un inicio movido a mano no cambia, y se manda para que las demás se ciñan a él', () => {
    const l = letra(
      [linea('a', 'uno dos', { inicio_ms: 5000, origen_inicio: 'manual' }), linea('b', 'tres')],
      100
    )
    expect(lineasParaSincronizar(l)).toEqual([
      { id: 'a', texto: 'uno dos', desde_ms: 5100 },
      { id: 'b', texto: 'tres' }
    ])
    const r = aplicarSincronia(l, [oida('a', 5250, 2), oida('b', 8000, 1)], O)
    expect(r.letra.lineas[0]).toMatchObject({ inicio_ms: 5000, origen_inicio: 'manual' })
    expect(r.letra.lineas[0]!.palabras).toHaveLength(2)
    expect(r.letra.lineas[1]!.inicio_ms).toBe(7900)
  })

  it('con poca confianza conserva el inicio que había y la señala', () => {
    const r = aplicarSincronia(
      letra([linea('a', 'hola', { inicio_ms: 1000 })]),
      [oida('a', 9000, 1, 0.1)],
      O
    )
    expect(r.letra.lineas[0]).toMatchObject({ inicio_ms: 1000, palabras: null })
    expect(r.dudosas).toEqual(['a'])
  })

  it('lo que venía dudoso de escribir la letra lo sigue siendo', () => {
    const r = aplicarSincronia(letra([linea('a', 'hola')]), [oida('a', 1000, 1)], {
      ...O,
      dudosas: new Set(['a'])
    })
    expect(r.dudosas).toEqual(['a'])
    expect(r.letra.lineas[0]!.inicio_ms).toBe(1000)
  })

  it('un inicio fuera de orden cede ante los más fiables y la letra sigue siendo válida', () => {
    const r = aplicarSincronia(
      letra([linea('a', 'uno'), linea('b', 'dos'), linea('c', 'tres')]),
      [oida('a', 1000, 1, 0.9), oida('b', 9000, 1, 0.3), oida('c', 3000, 1, 0.9)],
      O
    )
    expect(r.letra.lineas.map((l) => l.inicio_ms)).toEqual([1000, null, 3000])
    expect(validarInvariantesLetra(r.letra.lineas)).toEqual([])
  })

  it('un signo suelto no impide pintar el resto', () => {
    const a = oida('a', 1000, 3)
    a.palabras[1] = null
    const r = aplicarSincronia(letra([linea('a', 'hola — luna')]), [a], O)
    expect(palabrasVisibles(r.letra.lineas[0]!)?.map((p) => p.texto)).toEqual(['hola', '—', 'luna'])
  })

  it('aplicarla dos veces no cambia nada', () => {
    const al = [oida('a', 1000, 2), oida('b', 2500, 1)]
    const uno = aplicarSincronia(letra([linea('a', 'hola luna'), linea('b', 'ya')]), al, O)
    expect(aplicarSincronia(uno.letra, al, O).cambiadas).toEqual([])
  })

  it('con entradas al azar siempre aplica algo y nunca deja una letra no válida', () => {
    let s = 7
    let aplicadas = 0
    const azar = (n: number): number => (s = (s * 16807) % 2147483647) % n
    for (let k = 0; k < 300; k++) {
      const n = 2 + azar(6)
      let t = 0
      const lineas = Array.from({ length: n }, (_, i) => {
        t += 500 + azar(3000)
        const con = azar(3) > 0
        return linea(`l${String(i)}`, 'uno dos tres', {
          inicio_ms: con ? t : null,
          fin_ms: con && azar(2) ? t + 400 : null
        })
      })
      const al = lineas.map((l) => oida(l.id, azar(20_000), 3, azar(100) / 100))
      const r = aplicarSincronia(letra(lineas, azar(400) - 200), al, O)
      expect(validarInvariantesLetra(r.letra.lineas)).toEqual([])
      if (r.cambiadas.length > 0) aplicadas++
    }
    expect(aplicadas).toBeGreaterThan(290)
  })
})
