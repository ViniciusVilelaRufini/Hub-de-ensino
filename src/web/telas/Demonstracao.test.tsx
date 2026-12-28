// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada, aulaRevolucao } from '../../shared/exemplos'
import { Demonstracao } from './Demonstracao'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome })
const clicar = (nome: string | RegExp) => fireEvent.click(botao(nome))
const ir = (t: number) => fireEvent.change(screen.getByRole('slider', { name: 'Tempo do vídeo' }), { target: { value: String(t) } })
const passar = (segundos: number) => {
  for (let i = 0; i < segundos * 4; i++) act(() => void vi.advanceTimersByTime(250))
}
const tempo = () => (screen.getByRole('slider') as HTMLInputElement).value
const titulo = () => screen.queryByRole('heading', { level: 3 })?.textContent
const [sinais, fv, massagem] = aulaParada.cenas

describe('Demonstracao', () => {
  it('diz que não há vídeo e começa parada, 3 segundos antes da primeira cena', () => {
    render(<Demonstracao />)
    expect(screen.getByText('Demonstração, sem vídeo')).toBeTruthy()
    expect(tempo()).toBe('45')
    expect(titulo()).toBeUndefined()
    expect(screen.getByText('O primeiro assunto aparece em 0:48.')).toBeTruthy()
  })

  it('toca, pausa e toca em 2x', () => {
    render(<Demonstracao />)
    clicar('Tocar')
    passar(2)
    expect(tempo()).toBe('47')
    clicar('2x')
    passar(2)
    expect(tempo()).toBe('51')
    clicar('Pausar')
    passar(5)
    expect(tempo()).toBe('51')
  })

  it('a barra e os marcadores levam à cena, já com o diagrama pronto', () => {
    const { container } = render(<Demonstracao />)
    ir(140)
    expect(titulo()).toBe(fv!.titulo.curioso)
    expect(container.querySelector('.parte.espera')).toBeNull()
    clicar(/Ir para 0:48/)
    expect(titulo()).toBe(sinais!.titulo.curioso)
  })

  it('tocando, o diagrama da cena seguinte se constrói', () => {
    const { container } = render(<Demonstracao />)
    ir(134)
    clicar('Tocar')
    passar(1.25)
    expect(titulo()).toBe(fv!.titulo.curioso)
    expect(container.querySelector('.parte.espera')).toBeTruthy()
  })

  it('no trecho quieto mantém a última cena e avisa', () => {
    render(<Demonstracao />)
    ir(200)
    expect(titulo()).toBe(fv!.titulo.curioso)
    expect(screen.getByText(/Nada novo neste trecho/)).toBeTruthy()
  })

  it('Estudante vê a cena só dele; voltar ao Curioso mostra a anterior', () => {
    render(<Demonstracao />)
    ir(230)
    clicar('Estudante')
    expect(titulo()).toBe(massagem!.titulo.estudante)
    clicar('Fixar')
    clicar('Curioso')
    expect(titulo()).toBe(fv!.titulo.curioso)
  })

  it('Fixar segura a cena até soltar; "Não entendi" também fixa', () => {
    render(<Demonstracao />)
    ir(140)
    clicar('Não entendi')
    ir(320)
    expect(titulo()).toBe(fv!.titulo.curioso)
    expect(screen.getByText(/Fixado em 2:15/)).toBeTruthy()
    clicar('Soltar')
    expect(titulo()).toBe(aulaParada.cenas[3]!.titulo.curioso)
    expect(botao('Não entendi')).toBeTruthy()
  })

  it('mostra o assunto identificado, sem a pessoa escolher a área', () => {
    render(<Demonstracao />)
    expect(screen.getByText('Assunto identificado: Saúde')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Saúde|Matemática|História/ })).toBeNull()
    clicar('Ver outro exemplo')
    expect(screen.getByText('Assunto identificado: Matemática')).toBeTruthy()
    clicar('Ver outro exemplo')
    clicar('Ver outro exemplo')
    expect(screen.getByText('Assunto identificado: Saúde')).toBeTruthy()
  })

  it('troca de exemplo, com o rodapé da área', () => {
    render(<Demonstracao />)
    expect(screen.getByRole('contentinfo').textContent).toBe('Conteúdo educativo. Não substitui orientação médica.')
    ir(140)
    clicar('Ver outro exemplo')
    clicar('Ver outro exemplo')
    expect(tempo()).toBe('27')
    expect(screen.getByRole('contentinfo').textContent).toBe('Conteúdo educativo, preparado com IA. Confira as fontes.')
    ir(130)
    expect(titulo()).toBe(aulaRevolucao.cenas[1]!.titulo.curioso)
  })
})

describe('entrada para o vídeo de verdade', () => {
  it('leva a /assistir, com o título e o canal', () => {
    render(<Demonstracao />)
    const link = screen.getByRole('link', { name: /Assistir com vídeo de verdade/ })
    expect(link.getAttribute('href')).toBe('/assistir/neP2J172XDs')
    expect(screen.getByText(/geo ilustrada/)).toBeTruthy()
  })
})

describe('fim da demonstração', () => {
  it('para de tocar; um salto depois não volta a tocar sozinho', () => {
    render(<Demonstracao />)
    ir(521)
    clicar('Tocar')
    passar(2)
    ir(100)
    passar(2)
    expect(tempo()).toBe('100')
    expect(botao('Tocar')).toBeTruthy()
  })
})
