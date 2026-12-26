import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const raiz = fileURLToPath(new URL('../../', import.meta.url))
const leer = (ruta: string): string => readFileSync(join(raiz, ruta), 'utf8')
const readme = leer('README.md')
const guia = leer('INSTALAR.md')

const BASE = 'https://github.com/shinobi-karaoke/shinobi-karaoke/releases/latest/download/'
const DESCARGAS = {
  windows: { archivo: 'Shinobi-Karaoke-Windows-x64.exe', alt: 'Descargar para Windows' },
  mac: { archivo: 'Shinobi-Karaoke-Mac-chip-Apple.dmg', alt: 'Descargar para Mac con chip Apple' }
}

function slug(encabezado: string): string {
  return encabezado
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
}

function enlacesInternosSinDestino(texto: string): string[] {
  const destinos = new Set(
    texto
      .split('\n')
      .filter((linea) => /^#{1,6} /.test(linea))
      .map((linea) => slug(linea.replace(/^#{1,6} /, '').replace(/[*`]/g, '')))
  )
  return [...texto.matchAll(/\]\(#([^)]*)\)/g)]
    .map(([, destino]) => destino ?? '')
    .filter((destino) => !destinos.has(destino))
}

describe('README y guía de instalación', () => {
  it('los botones descargan la última versión estable de Windows y Mac', () => {
    for (const [sistema, { archivo, alt }] of Object.entries(DESCARGAS)) {
      const svg = `lanzamientos/descarga/descargar-${sistema}.svg`
      expect(readme).toContain(`[![${alt}](${svg})](${BASE}${archivo})`)
    }
    expect(readme.match(/releases\/latest\/download\//g)).toHaveLength(2)
    expect(`${readme}\n${guia}`).not.toContain('Todavía no hay ninguna versión publicada')
    expect(readme).toContain('Descárgala solo desde aquí o desde su [página de versiones]')
  })

  it('todas las imágenes y archivos que enlaza el README existen', () => {
    const rutas = [
      ...[...readme.matchAll(/(?:src|srcset)="([^"]+)"/g)].map((m) => m[1] ?? ''),
      ...[...readme.matchAll(/\]\(([^)#]+)/g)].map((m) => m[1] ?? '')
    ].filter((ruta) => ruta !== '' && !ruta.startsWith('http'))
    expect(rutas.length).toBeGreaterThan(8)
    expect(rutas.filter((ruta) => !existsSync(join(raiz, ruta)))).toEqual([])
    for (const [, atributos] of readme.matchAll(/<img ([^>]+)>/g)) {
      expect(atributos).toMatch(/alt="[^"]+"/)
    }
  })

  it('los botones SVG son válidos, accesibles y sin scripts ni recursos externos', () => {
    for (const [sistema, { alt }] of Object.entries(DESCARGAS)) {
      const svg = leer(`lanzamientos/descarga/descargar-${sistema}.svg`)
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="360" height="64"/)
      expect(svg).toContain('viewBox="0 0 360 64"')
      expect(svg).toContain('role="img"')
      expect(svg).toContain(`<title>${alt}</title>`)
      expect(svg).toContain('fill="#C8303B"')
      expect(svg).not.toMatch(/<script|foreignObject|<a[ >]|href=|url\(|@import/i)
      expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:\/\//)
    }
  })

  it('el README y la guía dan los mismos requisitos', () => {
    for (const texto of [readme, guia]) {
      expect(texto).toContain('8 GB')
      expect(texto).toContain('unos 14 MB por canción')
      expect(texto).toMatch(/entre 1 y 6 GB según tu equipo/)
      expect(texto).toContain('Los Mac con procesador Intel no son compatibles por ahora')
      expect(texto).toContain('La 0.2.3 es la última versión con instaladores para Linux')
    }
  })

  it('incluye las secciones requeridas y todos los enlaces internos resuelven', () => {
    for (const encabezado of [
      '## ¿Por qué mi equipo me avisa?',
      '## Si el navegador bloquea la descarga',
      '## Windows',
      '## Mac con chip Apple',
      '## Después de instalar',
      '## ¿Sigue sin abrirse?',
      '## Desinstalar'
    ]) {
      expect(guia).toContain(encabezado)
    }
    expect(enlacesInternosSinDestino(guia)).toEqual([])
    expect(guia.split('# Instalar Shinobi Karaoke')[1]).toContain(
      '](#si-el-navegador-bloquea-la-descarga)'
    )
    const windows = guia.split('\n## Windows')[1]?.split('\n## ')[0] ?? ''
    expect(windows).toContain('(#si-el-navegador-bloquea-la-descarga)')
    const navegador =
      guia.split('## Si el navegador bloquea la descarga')[1]?.split('\n## ')[0] ?? ''
    expect(navegador).toContain('**En Chrome:**')
    expect(navegador).toContain('**En Edge:**')
    expect(navegador).toMatch(/«Peligroso», «virus» o «malware»[^\n]*No lo conserves/)
  })

  it('conserva los textos de macOS 14 y los dos casos de compatibilidad', () => {
    expect(guia).toContain('Alternativa solo en macOS 14 Sonoma:')
    expect(guia).toContain('macOS 15 o posterior')
    expect(guia).toMatch(
      /## ¿Sigue sin abrirse\?[\s\S]*macOS dice que la app no es compatible con este Mac/
    )
    expect(guia).toMatch(/La app se abre pero dice «Necesitas actualizar macOS»/)
    expect(guia).toMatch(/Si pone \*\*Chip\*\*: tu versión de macOS es demasiado antigua/)
    expect(guia).toMatch(/Si pone \*\*Procesador\*\* \(Intel…\): tu Mac no es compatible/)
  })

  it('no recomienda rebajar protecciones', () => {
    const texto = `${readme}\n${guia}`
    expect(texto).not.toContain('~1–2 GB')
    expect(texto).not.toMatch(/--no-sandbox|apparmor_restrict|xattr|FUSE/i)
    expect(guia).not.toMatch(/modelo Rápido/i)
  })

  it('enlaza la guía de instalación', () => {
    expect(readme).toContain('[guía de instalación](INSTALAR.md)')
  })
})
