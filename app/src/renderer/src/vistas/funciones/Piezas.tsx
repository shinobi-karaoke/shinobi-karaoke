import { CircleAlert, CircleCheck, CircleX } from 'lucide-react'
import { FUNCIONES } from '@shared/funciones'
import type { EstadoFuncionesIpc } from '@shared/ipc'
import { AvisoEnLinea } from '../../componentes/AvisoEnLinea'
import { BarraProgreso } from '../../componentes/BarraProgreso'
import { Boton } from '../../componentes/Boton'
import { Icono } from '../../componentes/Icono'
import { textoDeError } from '../primer-arranque/modelo'
import estilos from './funciones.module.css'
import { tamano, textoAptitud, type AptitudIpc } from './modelo'
import { FN, FUNCION } from './textos'

const ICONO = { exito: CircleCheck, aviso: CircleAlert, error: CircleX }

export function Aptitud({ valor, estado }: { valor: AptitudIpc; estado: EstadoFuncionesIpc }) {
  const { tono, texto } = textoAptitud(valor, estado)
  return (
    <span className={`${estilos.aptitud} ${estilos[tono]}`}>
      <Icono icono={ICONO[tono]} tamano={14} />
      {texto}
    </span>
  )
}

export function Instalado() {
  return (
    <span className={`${estilos.aptitud} ${estilos.exito}`}>
      <Icono icono={CircleCheck} tamano={14} />
      {FN.instalado}
    </span>
  )
}

/** Avance de lo que se está añadiendo; nada en reposo. */
export function AvanceFunciones({ estado }: { estado: EstadoFuncionesIpc }) {
  const { actual } = estado
  if (!actual) return null
  const que = actual.pieza === 'ia' ? FN.ia : FUNCION[actual.pieza].nombre
  const pct = actual.total > 0 ? Math.min(99, Math.floor((100 * actual.bytes) / actual.total)) : 0
  return (
    <div className={estilos.bloque}>
      <span>{FN.avance(que, tamano(actual.bytes), tamano(actual.total))}</span>
      <BarraProgreso etiqueta={FN.descargando(que)} valor={pct} />
    </div>
  )
}

/** Fallo al añadir una función, con «Reintentar». */
export function ErrorFunciones({ estado }: { estado: EstadoFuncionesIpc }) {
  const { error } = estado
  if (!error || estado.actual) return null
  const t = textoDeError(error.codigo, estado.espacioIa || null, 'modelo')
  const reintentar = () => {
    const pieza = error.pieza === 'ia' ? FUNCIONES[0] : error.pieza
    void window.shinobi.funciones.instalar([pieza]).catch(() => undefined)
  }
  return (
    <AvisoEnLinea tipo="error" accion={<Boton onClick={reintentar}>{FN.reintentar}</Boton>}>
      <strong>{t.titulo}</strong> {t.cuerpo} {FN.sigueIgual}
    </AvisoEnLinea>
  )
}
