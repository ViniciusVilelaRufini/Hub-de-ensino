// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useNaTela } from './naTela'

function Alvo() {
  const { ref, visto } = useNaTela()
  return <div ref={ref}>{visto ? 'visto' : 'fora'}</div>
}
type Entrada = Partial<IntersectionObserverEntry>
let avisar: (e: Entrada) => void
let limites: number[]

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const entrada = (ratio: number, altura: number): Entrada => ({
  isIntersecting: ratio > 0,
  intersectionRatio: ratio,
  intersectionRect: { height: altura } as DOMRectReadOnly,
  rootBounds: { height: 900 } as DOMRectReadOnly,
})

function montar() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: (e: Entrada[]) => void, opcoes: IntersectionObserverInit) {
        avisar = (e) => act(() => cb([e]))
        limites = [opcoes.threshold ?? 0].flat()
      }
      observe() {}
      disconnect() {}
    },
  )
  render(<Alvo />)
}

describe('useNaTela', () => {
  it('um elemento comum conta com um quinto à vista', () => {
    montar()
    avisar(entrada(0.05, 15))
    expect(screen.getByText('fora')).toBeTruthy()
    avisar(entrada(0.2, 60))
    expect(screen.getByText('visto')).toBeTruthy()
  })

  it('um elemento muito mais alto que a tela também desenha', () => {
    montar()
    // Dez telas de altura: nunca passa de 0.1 à vista.
    expect(limites.some((l) => l > 0 && l <= 0.05)).toBe(true)
    avisar(entrada(0.02, 180))
    expect(screen.getByText('visto')).toBeTruthy()
  })
})
