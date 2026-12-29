// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaPronta } from '../../shared/aulaPronta'
import { aulaParada } from '../../shared/exemplos'
import { NOS_PAINEIS, type Movimento } from './construcao'
import { DiagramaView } from './diagramas/DiagramaView'
import { Explicacao } from './Explicacao'
import { Mapa } from './Mapa'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
function passar(ms: number, fatia = 50) {
  for (let i = 0; i < ms; i += fatia) act(() => void vi.advanceTimersByTime(fatia))
}
const tocando: Movimento = { tocando: true, pular: false, ...NOS_PAINEIS }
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

  it.each(aulaPronta.cenas.slice(1).map((c, i) => [c.id, aulaPronta.cenas[i]!.id] as const))(
    'cena %s: o destaque só sai depois do desenho, e os itens brotam até 4 s',
    (id, anterior) => {
      const cena = aulaPronta.cenas.find((c) => c.id === id)!
      const tela = (qual: string) => (
        <>
          <DiagramaView diagrama={aulaPronta.cenas.find((c) => c.id === qual)!.diagrama.estudante} movimento={tocando} />
          <Mapa aula={aulaPronta} nivel="estudante" cenaAtualId={qual} ate={cena.inicio} movimento={tocando} />
        </>
      )
      const { rerender } = render(tela(anterior))
      passar(4500)
      const antes = destacados()
      rerender(tela(id))
      let terminou = 0
      let saiu = 0
      for (let ms = 10; ms <= 4000; ms += 10) {
        passar(10, 10)
        if (!terminou && !document.querySelector('.quadro .espera')) terminou = ms
        if (!saiu && destacados()[0] !== antes[0]) saiu = ms
      }
      // A última peça ainda leva 450 ms para assentar.
      expect(saiu).toBeGreaterThanOrEqual(terminou + 400)
      expect(saiu).toBeLessThanOrEqual(2950)
      expect(document.querySelector('.por-vir')).toBeNull()
    },
  )
})

describe('um salto dentro da mesma cena', () => {
  it('o texto que se acendia fica pronto na hora', () => {
    const texto = (movimento: Movimento) => (
      <Explicacao cena={primeira!} nivel="curioso" glossario={[]} outroJeito={false} aoTrocarJeito={() => {}} tamanho="medio" fontes={[]} movimento={movimento} />
    )
    const { rerender } = render(texto(tocando))
    expect(document.querySelector('.entrando')).toBeTruthy()
    rerender(texto({ ...tocando, pular: true, salto: 1 }))
    expect(document.querySelector('.entrando')).toBeNull()
  })

  it('o broto que ainda se movia para: o mapa fica direto', () => {
    const { rerender } = render(mapa(primeira!.id, primeira!.inicio!))
    passar(4000)
    expect(document.querySelector('.mapa.direto')).toBeNull()
    rerender(mapa(primeira!.id, primeira!.inicio!, { ...tocando, pular: true, salto: 1 }))
    expect(document.querySelector('.mapa.direto')).toBeTruthy()
    const css = readFileSync('src/web/partes/partes.css', 'utf8')
    expect(css).toMatch(/\.mapa\.direto \.brota \{ animation: none; \}/)
  })
})
