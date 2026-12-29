// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Cabecalho } from './Cabecalho'
import { EmDoisPassos } from './EmDoisPassos'
import { Escolha } from './Escolha'

function Exemplo() {
  const [valor, setValor] = useState('a')
  return <Escolha rotulo="Nível" opcoes={[['a', 'Curioso'], ['b', 'Estudante']]} valor={valor} aoEscolher={setValor} />
}
/** O jsdom não desenha: cada opção mede 100 por 40, uma ao lado da outra. */
const medida = (nome: string, valor: (e: HTMLElement) => number) =>
  vi.spyOn(HTMLElement.prototype, nome as 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    return valor(this)
  })
beforeEach(() => {
  medida('offsetLeft', (e) => [...(e.parentElement?.children ?? [])].indexOf(e) * 100)
  medida('offsetTop', () => 3)
  medida('offsetWidth', () => 100)
  medida('offsetHeight', () => 40)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
const marca = (e: HTMLElement) => ['--marca-x', '--marca-y', '--marca-l', '--marca-a'].map((v) => e.style.getPropertyValue(v))

describe('Escolha', () => {
  it('troca pelo teclado e o marcador acompanha', async () => {
    render(<Exemplo />)
    const grupo = screen.getByRole('group', { name: 'Nível' })
    expect(marca(grupo)).toEqual(['0px', '3px', '100px', '40px'])
    // Na primeira pintura ele já nasce no lugar, sem deslizar.
    expect(grupo.dataset.marcado).toBe('parado')
    await userEvent.tab()
    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Estudante' }).getAttribute('aria-pressed')).toBe('true')
    expect(marca(grupo)).toEqual(['100px', '3px', '100px', '40px'])
    expect(grupo.dataset.marcado).toBe('desliza')
  })

  it('o marcador não aparece para o leitor de tela', () => {
    render(<Exemplo />)
    expect(screen.getByRole('group').children).toHaveLength(2)
  })
})

describe('menu', () => {
  it('o traço fica na página atual, escondido do leitor de tela', () => {
    render(<Cabecalho atual="/biblioteca" />)
    const menu = screen.getByRole('navigation')
    expect(marca(menu)[0]).toBe('100px')
    expect(menu.querySelector('.marca-do-menu')!.getAttribute('aria-hidden')).toBe('true')
  })

  it('sem página atual, não há traço', () => {
    render(<Cabecalho />)
    expect(screen.getByRole('navigation').dataset.marcado).toBeUndefined()
  })
})

describe('botão esperando', () => {
  it('avisa que trabalha, mantém o texto e não aceita outro clique', async () => {
    const confirmar = vi.fn()
    render(
      <EmDoisPassos className="botao-leve" confirmacao={null} ocupado esperando aoConfirmar={confirmar}>
        Remover
      </EmDoisPassos>,
    )
    const botao = screen.getByRole('button', { name: 'Remover' })
    expect(botao.getAttribute('aria-busy')).toBe('true')
    await userEvent.click(botao)
    expect(confirmar).not.toHaveBeenCalled()
  })
})
