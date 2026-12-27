import { useEffect, useState } from 'react'
import { QrCode } from 'lucide-react'
import { QR_A_LA_VISTA_MS } from '@shared/sesion'
import { Boton } from '../../../componentes/Boton'
import { Icono } from '../../../componentes/Icono'
import { ORG } from '../../../sala/textos'

/** Enseña unos segundos el QR de la sala en una esquina de la otra pantalla, también en plena canción. */
export function BotonQr() {
  const [aLaVista, setALaVista] = useState(false)
  useEffect(() => {
    if (!aLaVista) return
    const t = setTimeout(() => setALaVista(false), QR_A_LA_VISTA_MS)
    return () => clearTimeout(t)
  }, [aLaVista])
  const alternar = (): void => {
    const ver = !aLaVista
    window.shinobi.sala.mostrarQr(ver).then(
      () => setALaVista(ver),
      () => undefined
    )
  }
  return (
    <Boton aria-pressed={aLaVista} onClick={alternar}>
      <Icono icono={QrCode} tamano={16} />
      {aLaVista ? ORG.ocultarQr : ORG.mostrarQr}
    </Boton>
  )
}
