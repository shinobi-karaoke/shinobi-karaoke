import { createHash } from 'node:crypto'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  INSTALADORES,
  componerNotas,
  generarSumas,
  prepararPublicacion,
  verificarInstaladores
} from './preparar-publicacion.mjs'

const temporales: string[] = []
const sha = (texto: string): string => createHash('sha256').update(texto).digest('hex')

function carpetaConInstaladores(): string {
  const dir = mkdtempSync(join(tmpdir(), 'publicacion-'))
  temporales.push(dir)
  const por = {
    windows: [INSTALADORES[1]!],
    macos: [INSTALADORES[0]!]
  }
  for (const [so, nombres] of Object.entries(por)) {
    const sumas = nombres.map((n) => {
      writeFileSync(join(dir, n), `contenido de ${n}`)
      return `${sha(`contenido de ${n}`)}  ${n}\n`
    })
    writeFileSync(join(dir, `SHA256SUMS-${so}.txt`), sumas.join(''))
  }
  return dir
}

afterEach(() => {
  for (const d of temporales.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('instaladores y sumas', () => {
  it('genera SHA256SUMS.txt ordenado por nombre', () => {
    const dir = carpetaConInstaladores()
    verificarInstaladores(dir)
    const nombres = [...INSTALADORES].sort()
    expect(generarSumas(dir)).toBe(
      nombres.map((n) => `${sha(`contenido de ${n}`)}  ${n}`).join('\n') + '\n'
    )
  })

  it('falla con un instalador de más, de menos o una suma alterada', () => {
    let dir = carpetaConInstaladores()
    writeFileSync(join(dir, 'Otro.exe'), 'x')
    expect(() => verificarInstaladores(dir)).toThrow(/Sobran: Otro\.exe/)
    dir = carpetaConInstaladores()
    rmSync(join(dir, INSTALADORES[0]!))
    expect(() => verificarInstaladores(dir)).toThrow(/Faltan: Shinobi-Karaoke-Mac-chip-Apple\.dmg/)
    dir = carpetaConInstaladores()
    writeFileSync(join(dir, INSTALADORES[1]!), 'alterado')
    expect(() => verificarInstaladores(dir)).toThrow(/no coincide/)
  })
})

describe('notas', () => {
  const base = { aviso: '> aviso\n', cabecera: 'cabecera\n', notas: 'novedades\n' }

  it('pone aviso, cabecera y notas, y omite el aviso en una estable', () => {
    expect(componerNotas({ ...base, previa: true })).toBe('> aviso\n\ncabecera\n\nnovedades\n')
    expect(componerNotas({ ...base, previa: false })).toBe('cabecera\n\nnovedades\n')
    expect(componerNotas({ ...base, notas: '', previa: true })).toBe('> aviso\n\ncabecera\n')
  })

  it('falla con marcadores sin resolver', () => {
    expect(() => componerNotas({ ...base, notas: '⟦P1⟧', previa: false })).toThrow(/marcador/)
    expect(() => componerNotas({ ...base, notas: '{ENLACE_MAC}', previa: false })).toThrow()
  })
})

const SHA = '9e07c55' + 'a'.repeat(33)
const EJECUCION = 'https://github.com/shinobi-karaoke/shinobi-karaoke/actions/runs/42'
const raizReal = join(import.meta.dirname, '..', '..')

/** Raíz falsa con las plantillas reales y, opcionalmente, notas a mano de la versión. */
function raizConNotas(version: string, notas?: string): string {
  const raiz = mkdtempSync(join(tmpdir(), 'raiz-'))
  temporales.push(raiz)
  mkdirSync(join(raiz, '.github'), { recursive: true })
  cpSync(join(raizReal, '.github', 'publicacion'), join(raiz, '.github', 'publicacion'), {
    recursive: true
  })
  if (notas !== undefined) {
    const carpeta = join(raiz, 'lanzamientos', 'notas', version.replace(/-.*$/, ''))
    mkdirSync(carpeta, { recursive: true })
    writeFileSync(join(carpeta, `${version}.md`), notas)
  }
  return raiz
}

describe('prepararPublicacion', () => {
  const version = '9.9.9-alpha.1'
  const base = {
    version,
    etiqueta: 'v9.9.9-alpha.1',
    previa: true,
    compilacion: '9.9.9-alpha.1-1234',
    sha: SHA,
    ejecucion: EJECUCION
  }

  it('escribe notas.md, pie.md con los valores, que-cambio.json y datos.json sin generar_notas', () => {
    const entrada = carpetaConInstaladores()
    const salida = join(entrada, 'salida')
    const raiz = raizConNotas(version, '## Novedades\n\n- Algo.\n')
    const { datos, resumen } = prepararPublicacion({ entrada, salida, raiz, ...base })
    expect(datos).toEqual({ version, etiqueta: 'v9.9.9-alpha.1', previa: true })
    const notas = readFileSync(join(salida, 'notas.md'), 'utf8')
    expect(notas.startsWith('> **Versión preliminar.**')).toBe(true)
    expect(notas).toContain('tu navegador y tu sistema pueden avisarte')
    expect(notas).toContain('## Novedades')
    expect(readFileSync(join(salida, 'pie.md'), 'utf8')).toBe(
      '**Compilación:** `9.9.9-alpha.1-1234`, del commit ' +
        `[\`9e07c55\`](https://github.com/shinobi-karaoke/shinobi-karaoke/commit/${SHA}). ` +
        `Los instaladores se construyeron y se probaron en [esta ejecución de «Empaquetado y publicación»](${EJECUCION}).\n`
    )
    expect(readdirSync(salida)).toContain('que-cambio.json')
    expect(resumen).toContain('### Compilación (pie.md)')
    expect(resumen).toContain('«Qué cambió» se genera al publicar.')
    expect(resumen).not.toContain('**Aviso:**')
  })

  it('con etiqueta falla sin notas a mano o con una línea «> Borrador»', () => {
    const entrada = carpetaConInstaladores()
    const salida = join(entrada, 'salida')
    expect(() =>
      prepararPublicacion({ entrada, salida, raiz: raizConNotas(version), ...base })
    ).toThrow(/No existen las notas/)
    const conBorrador = raizConNotas(version, '> Borrador: revisar\n\n## Novedades\n')
    expect(() => prepararPublicacion({ entrada, salida, raiz: conBorrador, ...base })).toThrow(
      /> Borrador/
    )
  })

  it('en el ensayo solo lo avisa en el resumen', () => {
    const entrada = carpetaConInstaladores()
    const salida = join(entrada, 'salida')
    const ensayo = { entrada, salida, ensayo: true, ...base }
    const sin = prepararPublicacion({ ...ensayo, raiz: raizConNotas(version) })
    expect(sin.resumen).toContain('**Aviso:** No existen las notas')
    expect(sin.resumen).toContain('Ensayo: no se ha publicado nada.')
    const borrador = prepararPublicacion({
      ...ensayo,
      raiz: raizConNotas(version, '> Borrador: x\n')
    })
    expect(borrador.resumen).toContain('«> Borrador»')
  })

  it('falla con un marcador sin resolver y con datos de compilación incompletos', () => {
    const entrada = carpetaConInstaladores()
    const salida = join(entrada, 'salida')
    const raiz = raizConNotas(version, 'Texto con {PENDIENTE}\n')
    expect(() => prepararPublicacion({ entrada, salida, raiz, ...base })).toThrow(/marcador/)
    const ok = raizConNotas(version, 'Texto\n')
    expect(() =>
      prepararPublicacion({ entrada, salida, raiz: ok, ...base, ejecucion: undefined })
    ).toThrow(/se dan juntos/)
  })

  it('sin --compilacion sigue valiendo la llamada de siempre (sin pie.md)', () => {
    const entrada = carpetaConInstaladores()
    const salida = join(entrada, 'salida')
    const raiz = raizConNotas(version, 'Texto\n')
    prepararPublicacion({ entrada, salida, raiz, version, etiqueta: base.etiqueta, previa: true })
    expect(readdirSync(salida)).not.toContain('pie.md')
  })
})
