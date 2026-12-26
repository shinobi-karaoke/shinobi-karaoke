import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { rutaIcono } from './icono'

describe('rutaIcono', () => {
  it('sin empaquetar usa build/icon.png; empaquetada, el icono del ejecutable', () => {
    expect(rutaIcono(false, '/app')).toBe(join('/app', 'build', 'icon.png'))
    expect(rutaIcono(true, '/app')).toBeUndefined()
  })
})
