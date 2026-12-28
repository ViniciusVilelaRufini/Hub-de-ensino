import { describe, expect, it } from 'vitest'
import { custoEmDolares } from './modelos'

describe('custoEmDolares', () => {
  it.each([
    ['claude-opus-5-6', 24],
    ['claude-haiku-5-5', 0.6],
    ['gpt-6.3-astra', 48],
    ['gpt-6-luna', 0.6],
  ])('%s: um milhão de entrada e um de saída', (modelo, total) => {
    expect(custoEmDolares(modelo, { entrada: 1e6, saida: 1e6 })).toBeCloseTo(total)
  })

  it('modelo sem preço conhecido não tem custo inventado', () => {
    expect(custoEmDolares('outro', { entrada: 1, saida: 1 })).toBeNull()
  })
})
