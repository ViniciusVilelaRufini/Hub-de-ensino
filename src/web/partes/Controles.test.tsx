import { describe, expect, it } from 'vitest'
import { emLinha, FOLGA } from './Controles'

describe('marcadores das cenas em uma linha', () => {
  it('ficam no tempo exato quando há espaço', () => expect(emLinha([10, 30, 80], 1000)).toEqual([100, 300, 800]))

  it('cenas próximas se afastam o mínimo, em volta do lugar delas', () => {
    expect(emLinha([50, 51], 1000)).toEqual([505 - FOLGA / 2, 505 + FOLGA / 2])
  })

  it('14 cenas, várias juntas: na ordem, sem se cobrir e dentro da barra', () => {
    const x = emLinha([0, 1, 2, 24, 26, 28, 30, 44, 47, 56, 97, 98, 99, 100], 600)!
    x.slice(1).forEach((v, i) => expect(v - x[i]!).toBeGreaterThanOrEqual(FOLGA - 0.001))
    expect(x[0]).toBeGreaterThanOrEqual(0)
    expect(x.at(-1)).toBeLessThanOrEqual(600)
  })

  it('sem largura para todos, avisa para virar lista; sem cena, nada', () => {
    expect(emLinha([0, 50, 100], FOLGA)).toBeNull()
    expect(emLinha([], 500)).toEqual([])
  })
})
