import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// Los punteros de `fireEvent` no existen para jsdom, y capturarlos lanzaría un error. La app los trata como
// opcionales; la captura de verdad se prueba en los E2E.
for (const metodo of ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'] as const) {
  // Hay pruebas de reglas puras que corren sin DOM.
  if (typeof Element !== 'undefined') Reflect.deleteProperty(Element.prototype, metodo)
}

afterEach(() => {
  cleanup()
})

// Bajo carga (varias suites a la vez) la UI tarda más en asentarse: las esperas por condición
// (`findBy`, `waitFor`) tienen margen, sin retrasar a las pruebas que pasan a la primera (0208).
configure({ asyncUtilTimeout: 5000 })
