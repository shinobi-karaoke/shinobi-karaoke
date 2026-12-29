import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { funcionesInstaladas, manifiestoSchema, type FuncionId } from '../../shared'
import { ServicioConfig } from '../configuracion'
import { calcularRequisitosPrevios } from './deteccion'
import { crearInstaladorFunciones, type EstadoFunciones } from './funciones'
import { crearGestorRuntime, interpreteVenv, leerMarcador, medidorReal } from './gestor'
import type { DependenciasGestor } from './gestor'
import { requisitosDeIa } from './requisitos'

const REPO = join(__dirname, '../../../..')
const manifiesto = manifiestoSchema.parse(
  JSON.parse(readFileSync(join(REPO, 'app/resources/runtime-manifest.json'), 'utf8'))
)
const leer = (n: string): string => readFileSync(join(REPO, 'worker/requisitos', n), 'utf8')
const paquetes = (t: string): string[] =>
  [...t.matchAll(/^([A-Za-z0-9._-]+)==/gm)].map((m) => m[1] as string)

let datos: string
beforeEach(() => {
  datos = mkdtempSync(join(tmpdir(), 'shinobi-funciones-'))
})
afterEach(() => rmSync(datos, { recursive: true, force: true }))

async function montar(o: { falla?: string; colgar?: string; libre?: number } = {}) {
  const dirRuntime = join(datos, 'runtime')
  const py = interpreteVenv(dirRuntime, process.platform)
  const ordenes: string[] = []
  const listas: string[] = []
  const descargas: string[] = []
  const esc = { ...o }
  const config = await ServicioConfig.abrir(datos)
  const espacio = { bytesLibres: async () => esc.libre ?? 1e13 }
  const previos = await calcularRequisitosPrevios(
    { manifiesto, rutaDatos: datos, detectorGpu: { detectar: async () => null }, espacio },
    { platform: 'win32', arch: 'x64', emulada: false, versionSo: '10.0.26300' }
  )
  const deps: DependenciasGestor = {
    datos,
    manifiesto,
    config,
    deteccion: { requisitosPrevios: async () => previos },
    ejecutorUv: {
      async ejecutar(args, { señal }) {
        const orden = args.slice(1).join(' ')
        ordenes.push(args.slice(1, 3).join(' '))
        if (args[1] === 'pip') {
          listas.push(args.at(-1) as string)
          if (orden.includes('--no-deps')) {
            listas.push(readFileSync(args.at(-1) as string, 'utf8'))
            if (esc.colgar === 'ia') {
              await new Promise<void>((r) =>
                señal?.addEventListener('abort', () => r(), { once: true })
              )
              return { codigo: -1, stdout: '', ultimasLineas: [], cancelado: true }
            }
            if (esc.falla === 'ia') {
              delete esc.falla
              return { codigo: 2, stdout: '', ultimasLineas: ['boom'], cancelado: false }
            }
          }
        }
        if (args[1] === 'venv') {
          mkdirSync(join(py, '..'), { recursive: true })
          writeFileSync(py, '')
        }
        const stdout = args[1] === 'python' && args[2] === 'find' ? 'C:/python\n' : ''
        return { codigo: 0, stdout, ultimasLineas: [], cancelado: false }
      }
    },
    diagnosticador: {
      diagnosticar: async (d) => {
        ordenes.push('diagnostico')
        return { perfil: d.perfilPrevisto, gpu: null, vram_mb: null, motivo_rebaja: null }
      }
    },
    descargador: {
      async descargar(modelo, d) {
        if (esc.falla === modelo.id) {
          delete esc.falla
          throw Object.assign(new Error('sin red'), { codigo: 'SIN_CONEXION' })
        }
        descargas.push(modelo.id)
        mkdirSync(d.dirModelos, { recursive: true })
        writeFileSync(join(d.dirModelos, modelo.archivo), 'x')
        d.alProgreso?.({ bytes: modelo.bytes, total: modelo.bytes })
      }
    },
    medidor: medidorReal,
    espacio,
    raizRecursos: REPO,
    rutaCodigoWorker: join(REPO, 'worker'),
    intervaloMedicionMs: 5,
    intervaloEmisionMs: 0
  }
  const gestor = crearGestorRuntime(deps)
  const eventos: EstadoFunciones[] = []
  let usada: FuncionId | null = null
  const funciones = crearInstaladorFunciones({ ...deps, gestor, enUso: (id) => id === usada })
  funciones.suscribir((e) => eventos.push(e))
  return {
    gestor,
    funciones,
    config,
    ordenes,
    listas,
    descargas,
    eventos,
    usar: (id: FuncionId | null) => (usada = id),
    dirRuntime
  }
}

describe('requisitosDeIa', () => {
  it.each([
    ['win32-x64-cpu', 'win32-x64-basico'],
    ['win32-x64-cuda', 'win32-x64-basico'],
    ['darwin-arm64-mps', 'darwin-arm64-basico'],
    ['linux-x64-cuda', 'linux-x64-basico']
  ])('%s: básico + diferencia = completo, sin tocar yt-dlp', (completo, basico) => {
    const ia = requisitosDeIa(leer(`${completo}.txt`), leer(`${basico}.txt`))
    const nombres = paquetes(ia)
    expect(nombres).toContain('torch')
    expect(nombres).not.toContain('yt-dlp')
    expect([...nombres, ...paquetes(leer(`${basico}.txt`))].sort()).toEqual(
      paquetes(leer(`${completo}.txt`)).sort()
    )
    expect(ia).toContain('--index-url https://pypi.org/simple')
    // Ninguna huella queda suelta: antes de cada una hay un paquete u otra huella.
    const lineas = ia.split('\n')
    lineas.forEach((l, i) => {
      if (l.trimStart().startsWith('--hash')) expect(lineas[i - 1]).toMatch(/==|--hash/)
    })
  })
})

describe('motor básico y funciones', () => {
  it('la configuración inicial instala solo el motor básico, sin diagnóstico ni modelos', async () => {
    const t = await montar()
    expect(await t.gestor.instalar({ funciones: ['transcribir'] })).toEqual({ estado: 'completa' })
    expect(t.listas).toEqual([join(REPO, 'worker/requisitos/win32-x64-basico.txt')])
    expect(t.ordenes).not.toContain('diagnostico')
    expect(t.descargas).toEqual([])
    const c = t.config.obtener()
    expect(c.instalacion).toMatchObject({ estado: 'completa', nivel: 'basico' })
    expect(c.funciones.elegidas).toEqual(['separar', 'transcribir'])
    expect(funcionesInstaladas(c)).toEqual([])
    expect(await t.gestor.comprobarAlArrancar()).toEqual({ resultado: 'completa' })
  })

  it('añadir funciones instala una vez la IA y cada modelo, sin dejar de estar «completa»', async () => {
    const t = await montar()
    await t.gestor.instalar({ funciones: [] })
    const estados = new Set<string>()
    t.config.suscribir((c) => estados.add(c.instalacion.estado))
    const fin = await t.funciones.instalar(['sincronizar'])
    expect(fin).toEqual({
      instaladas: ['separar', 'sincronizar'],
      pendientes: [],
      actual: null,
      error: null
    })
    expect([...estados]).toEqual(['completa'])
    expect(t.descargas).toEqual(['calidad', 'sincronizar'])
    expect(t.eventos.map((e) => e.actual?.pieza)).toEqual(
      expect.arrayContaining(['ia', 'separar', 'sincronizar'])
    )
    expect((await leerMarcador(t.dirRuntime))?.sha256_requisitos).toBe(
      manifiesto.runtime['win32-x64']?.cpu?.sha256_requisitos
    )
    expect(existsSync(join(t.dirRuntime, 'requisitos-ia.txt'))).toBe(false)

    await t.funciones.instalar(['transcribir'])
    expect(t.ordenes.filter((o) => o === 'pip install')).toHaveLength(3) // básico, IA y voz
    expect(t.descargas).toEqual(['calidad', 'sincronizar', 'transcribir'])
  })

  it('si una reparación recrea el entorno, se reponen los paquetes de voz sin bajar el modelo', async () => {
    const t = await montar()
    await t.gestor.instalar({ funciones: [] })
    await t.funciones.instalar(['sincronizar'])
    expect(t.funciones.porReponer()).toEqual([])
    rmSync(join(t.dirRuntime, 'venv/shinobi-voz.json'))
    expect(t.funciones.porReponer()).toEqual(['sincronizar'])
    const modelos = t.descargas.length
    await t.funciones.instalar(['sincronizar'])
    expect(t.funciones.porReponer()).toEqual([])
    expect(t.descargas).toHaveLength(modelos)
  })

  it('si falla la IA, el motor básico sigue sirviendo y se puede reintentar', async () => {
    const t = await montar({ falla: 'ia' })
    await t.gestor.instalar({ funciones: ['separar'] })
    const r = await t.funciones.instalar(['separar'])
    expect(r.error?.pieza).toBe('ia')
    expect(t.config.obtener().instalacion).toMatchObject({ estado: 'completa', nivel: 'basico' })
    expect(await t.gestor.comprobarAlArrancar()).toEqual({ resultado: 'completa' })
    expect((await t.funciones.instalar(['separar'])).instaladas).toEqual(['separar'])
  })

  it('si falla un modelo, lo anterior queda instalado', async () => {
    const t = await montar({ falla: 'sincronizar' })
    await t.gestor.instalar({ funciones: [] })
    const r = await t.funciones.instalar(['sincronizar'])
    expect(r).toMatchObject({
      instaladas: ['separar'],
      error: { pieza: 'sincronizar', codigo: 'SIN_CONEXION' }
    })
  })

  it('cancelar no es un error y deja la app como estaba', async () => {
    const t = await montar({ colgar: 'ia' })
    await t.gestor.instalar({ funciones: [] })
    const p = t.funciones.instalar(['separar'])
    await expect.poll(() => t.listas.length).toBeGreaterThan(1)
    await t.funciones.cancelar()
    expect(await p).toEqual({ instaladas: [], pendientes: [], actual: null, error: null })
    expect(t.config.obtener().instalacion.nivel).toBe('basico')
  })

  it('sin espacio no descarga nada', async () => {
    const t = await montar()
    await t.gestor.instalar({ funciones: [] })
    const antes = t.ordenes.length
    const sin = await montar({ libre: 1e9 })
    const r = await sin.funciones.instalar(['separar'])
    expect(r.error?.codigo).toBe('SIN_ESPACIO')
    expect(sin.ordenes).toEqual([])
    expect(t.ordenes).toHaveLength(antes)
  })

  it('quitar borra el modelo; en uso, no; y tras quitar la separación no pide reparar', async () => {
    const t = await montar()
    await t.gestor.instalar({ funciones: [] })
    await t.funciones.instalar(['sincronizar'])
    t.usar('sincronizar')
    await expect(t.funciones.quitar('sincronizar')).rejects.toMatchObject({ codigo: 'EN_CURSO' })
    t.usar(null)
    await t.funciones.quitar('sincronizar')
    expect(existsSync(join(datos, 'modelos/sincronizar'))).toBe(false)
    expect(t.funciones.estado().instaladas).toEqual(['separar'])
    await t.funciones.quitar('separar')
    expect(t.funciones.estado().instaladas).toEqual([])
    expect(await t.gestor.comprobarAlArrancar()).toEqual({ resultado: 'completa' })
  })
})
