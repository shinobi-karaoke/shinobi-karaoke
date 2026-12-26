// Prepara lo que irá en la Release (ADR 0020 §4 y fase 10): comprueba los instaladores y sus sumas,
// genera SHA256SUMS.txt y compone notas.md (parte 1), pie.md y que-cambio.json; la parte 2 la
// compone `publicar`. No publica nada. Sin dependencias.
import { createHash } from 'node:crypto'
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const INSTALADORES = [
  'Shinobi-Karaoke-Mac-chip-Apple.dmg',
  'Shinobi-Karaoke-Windows-x64.exe'
]
const EXTENSIONES = /\.(exe|dmg)$/
const MARCADORES = /⟦|\{[A-Z][A-Z0-9_]*\}/
const COMMIT = /^[0-9a-f]{40}$/
export function sha256(ruta) {
  return createHash('sha256').update(readFileSync(ruta)).digest('hex')
}

/** Comprueba que están exactamente los instaladores y que cada SHA256SUMS-<so>.txt es cierto. */
export function verificarInstaladores(carpeta) {
  const archivos = readdirSync(carpeta)
  const encontrados = archivos.filter((n) => EXTENSIONES.test(n)).sort()
  const esperados = [...INSTALADORES].sort()
  const faltan = esperados.filter((n) => !encontrados.includes(n))
  const sobran = encontrados.filter((n) => !esperados.includes(n))
  if (faltan.length || sobran.length) {
    throw new Error(
      `Instaladores incorrectos. Faltan: ${faltan.join(', ') || 'ninguno'}. Sobran: ${sobran.join(', ') || 'ninguno'}.`
    )
  }
  const cubiertos = new Set()
  for (const nombre of archivos.filter((n) => /^SHA256SUMS-.+\.txt$/.test(n))) {
    const lineas = readFileSync(join(carpeta, nombre), 'utf8').split('\n').filter(Boolean)
    for (const linea of lineas) {
      const m = /^([0-9a-f]{64}) {2}(.+)$/.exec(linea)
      if (!m) throw new Error(`${nombre}: línea con formato inválido «${linea}»`)
      const [, hash, instalador] = m
      if (!existsSync(join(carpeta, instalador))) {
        throw new Error(`${nombre} cita ${instalador}, que no está`)
      }
      if (sha256(join(carpeta, instalador)) !== hash) {
        throw new Error(`${nombre}: la suma de ${instalador} no coincide`)
      }
      cubiertos.add(instalador)
    }
  }
  const sinSuma = esperados.filter((n) => !cubiertos.has(n))
  if (sinSuma.length) throw new Error(`Sin suma de verificación: ${sinSuma.join(', ')}`)
}

/** `SHA256SUMS.txt` en formato sha256sum, ordenado por nombre. */
export function generarSumas(carpeta) {
  return (
    [...INSTALADORES]
      .sort()
      .map((nombre) => `${sha256(join(carpeta, nombre))}  ${nombre}`)
      .join('\n') + '\n'
  )
}

/** aviso (si es previa) → cabecera → notas de la versión. Falla con marcadores sin resolver. */
export function componerNotas({ aviso, cabecera, notas, previa }) {
  const partes = [previa ? aviso : null, cabecera, notas].filter((p) => p && p.trim() !== '')
  const texto = partes.map((p) => p.trim()).join('\n\n') + '\n'
  if (MARCADORES.test(texto)) {
    throw new Error('notas.md contiene un marcador ⟦…⟧ o {…} sin resolver')
  }
  return texto
}

export function rutaNotas(raiz, version) {
  const base = version.replace(/-.*$/, '')
  return join(raiz, 'lanzamientos', 'notas', base, `${version}.md`)
}

/** Sustituye cada `{MARCADOR}` por su valor, literalmente, y falla si queda alguno sin resolver. */
export function resolver(plantilla, valores, nombre) {
  let texto = plantilla
  for (const [clave, valor] of Object.entries(valores)) {
    texto = texto.split(`{${clave}}`).join(valor)
  }
  const resto = texto.match(MARCADORES)
  if (resto) throw new Error(`${nombre} contiene un marcador sin resolver: ${resto[0]}`)
  return texto
}

/** Notas a mano obligatorias al publicar (fase 10): devuelve los problemas; en una etiqueta lanza. */
export function revisarNotasAMano({ existe, texto, ensayo }) {
  const problemas = []
  if (!existe) problemas.push('No existen las notas escritas a mano de esta versión.')
  else if (/^> Borrador/m.test(texto)) problemas.push('Las notas conservan una línea «> Borrador».')
  if (problemas.length && !ensayo) throw new Error(problemas.join(' '))
  return problemas
}

/** Verifica y devuelve las plantillas de la parte 2 (`que-cambio.json`). */
export function leerQueCambio(texto) {
  const q = JSON.parse(texto)
  const claves = ['separador', 'encabezado', 'todosLosCambios', 'compilacion', 'sinPr']
  for (const clave of [...claves, 'primeraVersion']) {
    if (typeof q[clave] !== 'string' || !q[clave]) {
      throw new Error(`que-cambio.json: falta «${clave}»`)
    }
  }
  if (!Array.isArray(q.quitar) || !Array.isArray(q.sustituciones)) {
    throw new Error('que-cambio.json: faltan «quitar» o «sustituciones»')
  }
  return q
}

/** «Compilación» con los valores resueltos (`pie.md`). */
export function componerPie({ plantilla, compilacion, sha, ejecucion }) {
  if (!COMMIT.test(sha)) throw new Error('--sha debe tener 40 caracteres hexadecimales')
  const valores = {
    NUMERO: compilacion,
    HASH: sha.slice(0, 7),
    SHA_COMPLETO: sha,
    RUN_URL: ejecucion
  }
  return resolver(plantilla, valores, 'pie.md').trim() + '\n'
}

/** Reúne instaladores, sumas, notas y datos en `salida`. Devuelve los datos y el resumen. */
export function prepararPublicacion({
  entrada,
  salida,
  raiz,
  version,
  etiqueta,
  previa,
  ensayo,
  compilacion,
  sha,
  ejecucion
}) {
  verificarInstaladores(entrada)
  mkdirSync(salida, { recursive: true })
  for (const nombre of INSTALADORES) copyFileSync(join(entrada, nombre), join(salida, nombre))
  writeFileSync(join(salida, 'SHA256SUMS.txt'), generarSumas(salida))

  const plantillas = join(raiz, '.github', 'publicacion')
  const leer = (ruta) => readFileSync(ruta, 'utf8')
  const archivoNotas = rutaNotas(raiz, version)
  const hayNotas = existsSync(archivoNotas)
  const textoNotas = hayNotas ? leer(archivoNotas) : ''
  const avisos = revisarNotasAMano({ existe: hayNotas, texto: textoNotas, ensayo })
  const notas = componerNotas({
    aviso: leer(join(plantillas, 'aviso-previa.md')),
    cabecera: leer(join(plantillas, 'cabecera.md')),
    notas: textoNotas,
    previa
  })
  writeFileSync(join(salida, 'notas.md'), notas)
  const textosQueCambio = leer(join(plantillas, 'que-cambio.json'))
  const queCambio = leerQueCambio(textosQueCambio)
  writeFileSync(join(salida, 'que-cambio.json'), textosQueCambio)
  let pie = ''
  if (compilacion || sha || ejecucion) {
    if (!compilacion || !sha || !ejecucion) {
      throw new Error('--compilacion, --sha y --ejecucion se dan juntos')
    }
    pie = componerPie({ plantilla: queCambio.compilacion, compilacion, sha, ejecucion })
    writeFileSync(join(salida, 'pie.md'), pie)
  }
  const datos = { version, etiqueta, previa }
  writeFileSync(join(salida, 'datos.json'), JSON.stringify(datos, null, 2) + '\n')

  const filas = [...INSTALADORES, 'SHA256SUMS.txt'].sort().map((nombre) => {
    const mb = (statSync(join(salida, nombre)).size / 1e6).toFixed(1)
    const hash = nombre === 'SHA256SUMS.txt' ? '—' : `\`${sha256(join(salida, nombre))}\``
    return `| ${nombre} | ${mb} | ${hash} |`
  })
  const rutaRelativa = archivoNotas.slice(raiz.length).replaceAll('\\', '/').replace(/^\//, '')
  const resumen = [
    `## Publicación preparada: ${etiqueta}`,
    '',
    `Tipo: **${previa ? 'versión preliminar (pre-release)' : 'versión estable'}**. Etiqueta prevista: \`${etiqueta}\`.`,
    '',
    '| Recurso | MB | SHA-256 |',
    '|---|---:|---|',
    ...filas,
    '',
    ...avisos.flatMap((a) => [`**Aviso:** ${a} Con una etiqueta, la publicación fallaría.`, '']),
    ...(hayNotas ? [`Notas de la versión: \`${rutaRelativa}\`.`, ''] : []),
    '### Parte 1 de las notas (notas.md)',
    '',
    '````markdown',
    notas.trimEnd(),
    '````',
    '',
    ...(pie ? ['### Compilación (pie.md)', '', '````markdown', pie.trimEnd(), '````', ''] : []),
    '«Qué cambió» se genera al publicar.',
    '',
    ...(ensayo ? ['Ensayo: no se ha publicado nada.', ''] : [])
  ].join('\n')
  return { datos, resumen }
}

function valor(argv, nombre) {
  const i = argv.indexOf(nombre)
  if (i < 0 || !argv[i + 1]) throw new Error(`Falta ${nombre}`)
  return argv[i + 1]
}

/** Valor de una opción, o `undefined` si no está. */
function opcion(argv, nombre) {
  const i = argv.indexOf(nombre)
  return i < 0 ? undefined : argv[i + 1]
}

function principal(argv) {
  const raiz = fileURLToPath(new URL('../../', import.meta.url))
  const { datos, resumen } = prepararPublicacion({
    entrada: valor(argv, '--entrada'),
    salida: valor(argv, '--salida'),
    raiz,
    version: valor(argv, '--version'),
    etiqueta: valor(argv, '--etiqueta'),
    previa: valor(argv, '--previa') === 'true',
    ensayo: argv.includes('--ensayo'),
    compilacion: opcion(argv, '--compilacion'),
    sha: opcion(argv, '--sha'),
    ejecucion: opcion(argv, '--ejecucion')
  })
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumen + '\n')
  }
  console.log(JSON.stringify(datos))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    principal(process.argv.slice(2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
