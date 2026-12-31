import { describe, expect, it, vi } from 'vitest'
import { SalidaMotor } from './salidaMotor'

function contexto(fallan: string[] = []) {
  const setSinkId = vi.fn((id: string | { type: 'none' }) =>
    typeof id === 'string' && fallan.includes(id)
      ? Promise.reject(new Error('x'))
      : Promise.resolve()
  )
  return { ctx: { state: 'running', setSinkId } as unknown as AudioContext, setSinkId }
}

describe('SalidaMotor', () => {
  it('sin elegir nada no toca el contexto', () => {
    const { ctx, setSinkId } = contexto()
    const s = new SalidaMotor('')
    s.conectar(ctx)
    expect(setSinkId).not.toHaveBeenCalled()
    expect(s.pendiente()).toBeNull()
  })

  it('aplica lo pedido antes de tener contexto y, con varios cambios seguidos, solo el último', async () => {
    const { ctx, setSinkId } = contexto()
    const s = new SalidaMotor('')
    s.fijar('a')
    s.conectar(ctx)
    s.fijar('b')
    s.fijar(null)
    await s.pendiente()
    expect(setSinkId.mock.calls).toEqual([['a'], [{ type: 'none' }]])
    expect(s.pendiente()).toBeNull()
  })

  it('si falla usa el respaldo y avisa; al volver a la predeterminada la pone de verdad', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { ctx, setSinkId } = contexto(['roto'])
    const fallo = vi.fn()
    const s = new SalidaMotor(null, fallo)
    s.conectar(ctx)
    s.fijar('roto')
    await s.pendiente()
    expect(setSinkId.mock.calls).toEqual([['roto'], [{ type: 'none' }]])
    expect(fallo).toHaveBeenLastCalledWith(true)
    s.fijar('')
    await s.pendiente()
    expect(setSinkId).toHaveBeenLastCalledWith('')
    expect(fallo).toHaveBeenLastCalledWith(false)
  })
})
