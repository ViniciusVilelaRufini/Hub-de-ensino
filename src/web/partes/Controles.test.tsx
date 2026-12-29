import { describe, expect, it } from 'vitest'
import { fileiras } from './Controles'

describe('marcadores de cenas próximas', () => {
  it('ficam na mesma fileira quando há espaço', () => expect(fileiras([10, 30, 80])).toEqual([0, 0, 0]))
  it('descem quando ficariam um sobre o outro', () => expect(fileiras([10, 12, 14, 30])).toEqual([0, 1, 2, 0]))
})
