// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../../shared/exemplos'
import type { Movimento } from './construcao'
import { Mapa } from './Mapa'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
function passar(ms: number) {
  for (let i = 0; i < ms; i += 50) act(() => void vi.advanceTimersByTime(50))
}
const tocando: Movimento = { tocando: true, pular: false, atraso: 500 }
const [primeira, segunda] = aulaParada.cenas
const mapa = (cena: string, ate: number, movimento = tocando) => (
  <Mapa aula={aulaParada} nivel="curioso" cenaAtualId={cena} ate={ate} movimento={movimento} />
)
const atuais = () => [...document.querySelectorAll('[aria-current]')].map((e) => e.textContent)
const destacados = () => [...document.querySelectorAll('[data-alvo]')].map((e) => e.textContent)
const nomeDe = (id: string) => aulaParada.mapa.ramos.flatMap((r) => r.itens).find((i) => i.cenaId === id)!.nome.curioso

describe('o destaque do mapa', () => {
  it('um só item atual: muda na hora para o leitor de tela, e o destaque caminha depois', () => {
    const { rerender } = render(mapa(primeira!.id, primeira!.inicio!))
    passar(4000)
    expect(atuais()).toEqual([nomeDe(primeira!.id)])
    expect(destacados()).toEqual([nomeDe(primeira!.id)])

    rerender(mapa(segunda!.id, segunda!.inicio!))
    expect(atuais()).toEqual([nomeDe(segunda!.id)])
    expect(destacados()).toEqual([nomeDe(primeira!.id)])
    // O item novo já se lê; brota depois de o destaque chegar.
    expect(screen.getByText(nomeDe(segunda!.id)).className).toContain('por-vir')
    passar(4000)
    expect(destacados()).toEqual([nomeDe(segunda!.id)])
    expect(screen.getByText(nomeDe(segunda!.id)).className).toContain('brota')
    // Quem já tinha brotado não volta a esperar.
    expect(screen.getByText(nomeDe(primeira!.id)).className).not.toContain('por-vir')
  })

  it('pausado, espera; num pulo, chega direto', () => {
    const { rerender } = render(mapa(primeira!.id, primeira!.inicio!))
    passar(4000)
    rerender(mapa(segunda!.id, segunda!.inicio!, { ...tocando, tocando: false }))
    passar(5000)
    expect(destacados()).toEqual([nomeDe(primeira!.id)])
    rerender(mapa(segunda!.id, segunda!.inicio!, { ...tocando, pular: true }))
    expect(destacados()).toEqual([nomeDe(segunda!.id)])
    expect(document.querySelector('.mapa.direto')).toBeTruthy()
  })
})
