import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../estilos/base.css'
import { AppSala } from './AppSala'

/** Página del celular (ADR 0038). La sirve la app en la red local: aquí no existe `window.shinobi`. */
const raiz = document.getElementById('root')
if (!raiz) throw new Error('No se encontró #root')
createRoot(raiz).render(
  <StrictMode>
    <AppSala />
  </StrictMode>
)
