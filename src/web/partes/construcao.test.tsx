// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useConstrucao, type Movimento } from './construcao'

const tocando: Movimento = { tocando: true, pular: false }
const pausado: Movimento = { tocando: false, pular: false }

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function montar(etapas = 5, movimento = tocando) {
  return renderHook((p) => useConstrucao(p.chave, p.etapas, p.movimento), {
    initialProps: { chave: 'a', etapas, movimento },
  })
}

/** Avança o relógio em fatias, para o React montar o temporizador seguinte. */
function passar(ms: number) {
  for (let i = 0; i < ms; i += 50) act(() => void vi.advanceTimersByTime(50))
}

describe('useConstrucao', () => {
  it.each([1, 3, 6, 20])('avança por etapas e termina em até 4 s (%i etapas)', (etapas) => {
    const { result } = montar(etapas)
    expect(result.current.etapa).toBe(0)
    const vistas = new Set<number>()
    for (let i = 0; i < 4000; i += 50) {
      passar(50)
      vistas.add(result.current.etapa)
    }
    expect(result.current.etapa).toBe(etapas)
    expect(vistas.size).toBeGreaterThanOrEqual(etapas)
  })

  it('congela quando o vídeo pausa e retoma do mesmo ponto', () => {
    const { result, rerender } = montar()
    passar(1300)
    const parou = result.current.etapa
    expect(parou).toBeGreaterThan(0)
    expect(parou).toBeLessThan(5)

    rerender({ chave: 'a', etapas: 5, movimento: pausado })
    passar(5000)
    expect(result.current).toMatchObject({ etapa: parou, parado: true })

    rerender({ chave: 'a', etapas: 5, movimento: tocando })
    expect(result.current.etapa).toBe(parou)
    passar(4000)
    expect(result.current.etapa).toBe(5)
  })

  it('pular vai direto ao fim, e soltar o pulo não repete', () => {
    const { result, rerender } = montar(5, { tocando: false, pular: true })
    expect(result.current).toMatchObject({ etapa: 5, direto: true })
    rerender({ chave: 'a', etapas: 5, movimento: tocando })
    expect(result.current).toMatchObject({ etapa: 5, direto: true })
  })

  it('pular no meio da construção completa na hora', () => {
    const { result, rerender } = montar()
    passar(800)
    rerender({ chave: 'a', etapas: 5, movimento: { tocando: true, pular: true } })
    expect(result.current.etapa).toBe(5)
  })

  it('com movimento reduzido mostra o estado final, até no "Ver de novo"', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    const { result } = montar()
    expect(result.current.etapa).toBe(5)
    act(() => result.current.repetir())
    expect(result.current.etapa).toBe(5)
  })

  it('recomeça quando a chave muda', () => {
    const { result, rerender } = montar()
    passar(4000)
    rerender({ chave: 'b', etapas: 3, movimento: tocando })
    expect(result.current).toMatchObject({ etapa: 0, direto: false })
    passar(4000)
    expect(result.current.etapa).toBe(3)
  })

  it('"Ver de novo" recomeça mesmo com o vídeo pausado e depois de um pulo', () => {
    const { result } = montar(5, { tocando: false, pular: true })
    act(() => result.current.repetir())
    expect(result.current).toMatchObject({ etapa: 0, parado: false, direto: false })
    passar(4000)
    expect(result.current.etapa).toBe(5)
  })

  it('limpa os temporizadores ao desmontar', () => {
    const { unmount } = montar()
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('"Ver de novo" e o vídeo', () => {
  const comSalto = (salto: number, m: Movimento): Movimento => ({ ...m, salto })

  it('pausar durante a repetição congela; tocar retoma', () => {
    const { result, rerender } = montar()
    passar(4000)
    act(() => result.current.repetir())
    passar(800)
    const parou = result.current.etapa
    rerender({ chave: 'a', etapas: 5, movimento: pausado })
    passar(4000)
    expect(result.current).toMatchObject({ etapa: parou, parado: true })
    rerender({ chave: 'a', etapas: 5, movimento: tocando })
    passar(4000)
    expect(result.current.etapa).toBe(5)
  })

  it('pausar uma repetição feita depois de um pulo também congela', () => {
    const { result, rerender } = montar(5, { tocando: true, pular: true })
    act(() => result.current.repetir())
    passar(800)
    rerender({ chave: 'a', etapas: 5, movimento: { tocando: false, pular: true } })
    passar(4000)
    expect(result.current.etapa).toBeLessThan(5)
  })

  it('começada com o vídeo pausado, anda até o fim', () => {
    const { result } = montar(5, pausado)
    act(() => result.current.repetir())
    passar(4000)
    expect(result.current.etapa).toBe(5)
  })

  it('um pulo durante a repetição leva ao estado final, mesmo na mesma cena', () => {
    const { result, rerender } = montar(5, comSalto(1, { tocando: false, pular: true }))
    act(() => result.current.repetir())
    passar(400)
    rerender({ chave: 'a', etapas: 5, movimento: comSalto(2, { tocando: false, pular: true }) })
    expect(result.current).toMatchObject({ etapa: 5, direto: true })
  })
})

describe('atraso antes da primeira etapa', () => {
  const comAtraso = (m: Movimento): Movimento => ({ ...m, atraso: 500 })

  it('nada entra antes dele, e tudo acaba em até 4 s', () => {
    const { result } = montar(5, comAtraso(tocando))
    passar(1000)
    expect(result.current.etapa).toBe(0)
    passar(100)
    expect(result.current.etapa).toBeGreaterThan(0)
    passar(2500)
    expect(result.current.etapa).toBe(5)
  })

  it('pausar segura o atraso; pular mostra tudo', () => {
    const { result, rerender } = montar(5, comAtraso(tocando))
    passar(300)
    rerender({ chave: 'a', etapas: 5, movimento: comAtraso(pausado) })
    passar(5000)
    expect(result.current.etapa).toBe(0)
    rerender({ chave: 'a', etapas: 5, movimento: comAtraso(tocando) })
    passar(700)
    expect(result.current.etapa).toBe(0)
    rerender({ chave: 'a', etapas: 5, movimento: comAtraso({ tocando: true, pular: true }) })
    expect(result.current).toMatchObject({ etapa: 5, direto: true })
  })

  it('pausar guarda o que faltava do atraso, e o que faltava de cada etapa', () => {
    const { result, rerender } = montar(5, comAtraso(tocando))
    const pausar = () => {
      rerender({ chave: 'a', etapas: 5, movimento: comAtraso(pausado) })
      passar(3000)
      rerender({ chave: 'a', etapas: 5, movimento: comAtraso(tocando) })
    }
    passar(400)
    pausar()
    // 400 de 500 ms já tinham passado: faltam 100 e a etapa, de 580.
    passar(400)
    pausar()
    expect(result.current.etapa).toBe(0)
    passar(300)
    expect(result.current.etapa).toBe(1)
  })

  it('`ate` diz quando a última etapa entra', () => {
    const { result } = montar(20, { ...comAtraso(tocando), ate: 2480 })
    passar(2350)
    expect(result.current.etapa).toBeLessThan(20)
    passar(150)
    expect(result.current.etapa).toBe(20)
  })

  it('um salto na mesma cena para o que ainda se move, mesmo com tudo já no lugar', () => {
    const { result, rerender } = montar(1)
    passar(650)
    expect(result.current).toMatchObject({ etapa: 1, direto: false })
    rerender({ chave: 'a', etapas: 1, movimento: { tocando: true, pular: true, salto: 1 } })
    expect(result.current).toMatchObject({ etapa: 1, direto: true })
    act(() => result.current.repetir())
    expect(result.current.direto).toBe(false)
  })

  it('"Ver de novo" não espera', () => {
    const { result } = montar(1, comAtraso({ tocando: true, pular: true }))
    act(() => result.current.repetir())
    passar(600)
    expect(result.current.etapa).toBe(1)
  })
})
