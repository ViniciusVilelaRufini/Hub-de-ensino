// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { navegar } from './rota'

describe('o cartão que voa do Início para a Preparação', () => {
  let nomeNaHora = ''
  const iniciar = vi.fn((troca: () => void) => {
    nomeNaHora = document.querySelector<HTMLElement>('[data-voo]')!.style.viewTransitionName
    troca()
  })
  const movimento = (reduzido: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: reduzido }))

  beforeEach(() => {
    window.history.replaceState(null, '', '/')
    document.body.innerHTML = '<section data-voo></section>'
    nomeNaHora = ''
    iniciar.mockClear()
    Object.assign(document, { startViewTransition: iniciar })
    movimento(false)
  })
  afterEach(() => {
    delete (document as { startViewTransition?: unknown }).startViewTransition
    vi.unstubAllGlobals()
  })

  it('dá o nome ao cartão e troca a tela dentro da transição', () => {
    navegar('/preparar/abcdefghijk')
    expect(iniciar).toHaveBeenCalledTimes(1)
    expect(nomeNaHora).toBe('voo')
    expect(window.location.pathname).toBe('/preparar/abcdefghijk')
  })

  it('com movimento reduzido, troca direto', () => {
    movimento(true)
    navegar('/preparar/abcdefghijk')
    expect(iniciar).not.toHaveBeenCalled()
    expect(window.location.pathname).toBe('/preparar/abcdefghijk')
  })

  it('sem a API, troca direto', () => {
    delete (document as { startViewTransition?: unknown }).startViewTransition
    navegar('/preparar/abcdefghijk')
    expect(window.location.pathname).toBe('/preparar/abcdefghijk')
  })

  it('em outras trocas não há voo', () => {
    navegar('/biblioteca')
    expect(iniciar).not.toHaveBeenCalled()
  })
})
