// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaPronta, videoPronto } from '../../shared/aulaPronta'
import { App } from '../App'
import { guardados } from '../guardados'
import { memoria } from '../memoria'
import { guardarCartoesDaResposta } from '../cartoesDeResposta'
import { registroPronto } from '../registroPronto'

const ID = 'rrrrrrrrrrr'
const [c1, c2] = aulaPronta.cartoes

function estudado() {
  const base = registroPronto()
  guardados.salvar({ ...base, aula: aulaPronta, legenda: { ...base.legenda, videoId: ID, titulo: 'Revoluções' } })
}
/** Cartões incluídos neste dia vencem no dia seguinte. */
const incluir = (em = '2027-01-01') => memoria.incluir(ID, aulaPronta, 'curioso', em)

const pedir = vi.fn(() => new Promise<Response>(() => {}))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 10, 12))
  vi.stubGlobal('fetch', pedir)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function abrir(endereco = '/hoje') {
  window.history.replaceState(null, '', endereco)
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
const tecla = (key: string, code = key) => fireEvent.keyDown(document.body, { key, code })
const espaco = () => tecla(' ', 'Space')
const botao = (nome: RegExp) => screen.getByRole('button', { name: nome })

describe('Revisão do dia', () => {
  it('cartão de uma resposta aparece com os outros e dá para tirar', () => {
    const resposta = { titulo: 'Juros', cartoes: [{ frente: 'O que é juro?', verso: 'Preço do dinheiro.', soEstudante: false }] } as never
    guardarCartoesDaResposta(resposta, 'curioso', '2027-01-01')
    abrir()
    expect(screen.getByText('O que é juro?')).toBeTruthy()
    fireEvent.click(botao(/Virar o cartão/))
    expect(screen.queryByRole('link', { name: /Ver a cena/ })).toBeNull()
    fireEvent.click(botao(/Tirar da revisão/))
    expect(memoria.listar()).toEqual([])
    expect(screen.queryByText('O que é juro?')).toBeNull()
  })

  it('mostra a pergunta, e a resposta só depois de virar', () => {
    estudado()
    incluir()
    abrir()
    expect(document.title).toBe('Revisão do dia · Hub de ensino')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Revisão do dia')
    expect(screen.getByText('Cartão 1 de 4')).toBeTruthy()
    expect(screen.getByText(c1!.frente)).toBeTruthy()
    expect(screen.queryByText(c1!.verso)).toBeNull()
    expect(screen.queryByRole('button', { name: /Lembrei/ })).toBeNull()
    fireEvent.click(botao(/Virar o cartão/))
    expect(screen.getByText(c1!.verso)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Ver a cena/ }).getAttribute('href')).toMatch(new RegExp(`^/assistir/${ID}\\?t=\\d+$`))
    expect(pedir).not.toHaveBeenCalled()
  })

  describe('com animações', () => {
    // O jsdom não anima: basta parecer que sim, e o fim da animação é avisado à mão.
    beforeEach(() => void Object.assign(Element.prototype, { getAnimations: () => [] }))
    afterEach(() => void Reflect.deleteProperty(Element.prototype, 'getAnimations'))
    const saindo = () => [...document.querySelectorAll<HTMLElement>('.saindo')]

    it('o cartão que sai é só uma cópia muda: o próximo já responde à tecla seguinte', () => {
      estudado()
      incluir()
      abrir()
      espaco()
      tecla('1', 'Digit1')
      expect(saindo()).toHaveLength(1)
      expect(saindo()[0]!.className).toContain('lembrou')
      expect(saindo()[0]!.getAttribute('aria-hidden')).toBe('true')
      expect(screen.getByText('Cartão 2 de 4')).toBeTruthy()
      espaco()
      expect(screen.getAllByText(c2!.verso)).toHaveLength(1)
      tecla('2', 'Digit2')
      expect(screen.getByText('Cartão 3 de 4')).toBeTruthy()
      expect(saindo()).toHaveLength(1)
      expect(saindo()[0]!.className).toContain('nao-lembrou')
      fireEvent.animationEnd(saindo()[0]!)
      expect(saindo()).toHaveLength(0)
    })

    it('com movimento reduzido, nada sai voando', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
      estudado()
      incluir()
      abrir()
      espaco()
      tecla('1', 'Digit1')
      expect(saindo()).toHaveLength(0)
      expect(screen.getByText('Cartão 2 de 4')).toBeTruthy()
    })
  })

  it('no seletor de tema, espaço, 1 e 2 são dele e não mexem no cartão', () => {
    estudado()
    incluir()
    abrir()
    const tema = screen.getByRole('combobox', { name: 'Tema' })
    expect(fireEvent.keyDown(tema, { key: ' ', code: 'Space' })).toBe(true)
    expect(botao(/Virar o cartão/)).toBeTruthy()
    fireEvent.click(botao(/Virar o cartão/))
    fireEvent.keyDown(tema, { key: '1', code: 'Digit1' })
    expect(botao(/Lembrei/)).toBeTruthy()
  })

  it('tudo pelo teclado, com os atalhos escritos na tela; ao terminar, o total revisado', () => {
    estudado()
    incluir()
    abrir()
    expect(botao(/Virar o cartão/).textContent).toContain('Espaço')
    tecla('1')
    expect(memoria.ler(ID, c1!.id)!.passo).toBe(0)
    espaco()
    expect(botao(/^Lembrei/).textContent).toContain('1')
    expect(botao(/Não lembrei/).textContent).toContain('2')
    tecla('1')
    expect(memoria.ler(ID, c1!.id)).toMatchObject({ passo: 1, venceEm: '2027-01-13' })
    expect(screen.getByText(c2!.frente)).toBeTruthy()
    expect(screen.queryByText(c2!.verso)).toBeNull()
    espaco()
    tecla('2')
    expect(memoria.ler(ID, c2!.id)).toMatchObject({ passo: 0, venceEm: '2027-01-11' })
    for (let i = 0; i < 2; i++) {
      espaco()
      tecla('1')
    }
    expect(screen.getByText('Você revisou 4 cartões.')).toBeTruthy()
    expect(screen.getByText('A próxima revisão é em 11 de janeiro.')).toBeTruthy()
  })

  it('outra aba já respondeu o cartão: não avança duas vezes', () => {
    estudado()
    incluir()
    abrir()
    memoria.salvar({ videoId: ID, cartaoId: c1!.id, passo: 1, venceEm: '2027-01-13' })
    espaco()
    tecla('1')
    expect(memoria.ler(ID, c1!.id)).toMatchObject({ passo: 1, venceEm: '2027-01-13' })
  })

  it('nada vencido: diz quando é a próxima; sem cartão nenhum: diz como eles aparecem', () => {
    estudado()
    incluir('2027-01-10')
    abrir()
    expect(screen.getByText('Nada para revisar hoje.')).toBeTruthy()
    expect(screen.getByText('A próxima revisão é em 11 de janeiro.')).toBeTruthy()
    cleanup()
    localStorage.clear()
    abrir()
    expect(screen.getByText(/aparecem quando você chega ao fim de um vídeo/)).toBeTruthy()
  })

  it('cartões de um vídeo que não está mais guardado não aparecem', () => {
    incluir()
    abrir()
    expect(screen.queryByText(c1!.frente)).toBeNull()
  })

  it('o cabeçalho marca a página atual', () => {
    abrir()
    const menu = () => within(screen.getByRole('navigation', { name: 'Principal' }))
    expect(menu().getByRole('link', { name: 'Revisão do dia' }).getAttribute('aria-current')).toBe('page')
    expect(menu().getByRole('link', { name: 'Início' }).getAttribute('aria-current')).toBeNull()
    fireEvent.click(menu().getByRole('link', { name: 'Início' }))
    expect(menu().getByRole('link', { name: 'Início' }).getAttribute('aria-current')).toBe('page')
  })
})

describe('Os cartões no resto do site', () => {
  it('o início mostra quantos há para hoje, só quando há', () => {
    estudado()
    incluir('2027-01-10')
    abrir('/')
    expect(screen.queryByRole('link', { name: /para rever hoje/ })).toBeNull()
    cleanup()
    localStorage.clear()
    estudado()
    incluir()
    abrir('/')
    expect(screen.getByRole('link', { name: '4 cartões para rever hoje' }).getAttribute('href')).toBe('/hoje')
  })

  it('remover o vídeo na biblioteca apaga os cartões dele, e o início não chama mais para rever', () => {
    estudado()
    incluir()
    abrir('/biblioteca')
    fireEvent.click(screen.getByRole('button', { name: 'Remover Revoluções' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar remoção de Revoluções' }))
    expect(memoria.listar()).toEqual([])
    cleanup()
    abrir('/')
    expect(screen.queryByRole('link', { name: /para rever hoje/ })).toBeNull()
  })

  it('abrir a revisão do vídeo põe os cartões na memória; o início, não', () => {
    abrir('/')
    expect(memoria.listar()).toEqual([])
    cleanup()
    abrir(`/revisao/${videoPronto.id}`)
    expect(memoria.listar()).toHaveLength(4)
    expect(memoria.listar()[0]!.venceEm).toBe('2027-01-11')
    fireEvent.click(screen.getByRole('button', { name: 'Estudante' }))
    expect(memoria.listar()).toHaveLength(5)
  })
})

describe('revisão com outra aba', () => {
  it('a região falada é sempre a mesma, e só contam os cartões respondidos aqui', () => {
    estudado()
    incluir()
    abrir()
    const regiao = document.querySelector('[aria-live="polite"]')!
    const total = memoria.listar().length
    espaco()
    expect(document.querySelector('[aria-live="polite"]')).toBe(regiao)
    expect(regiao.isConnected && regiao.textContent).toBeTruthy()
    tecla('1')
    // Os outros são respondidos em outra aba.
    for (const c of memoria.listar()) if (c.venceEm <= '2027-01-10') memoria.salvar({ ...c, venceEm: '2027-02-01' })
    for (let i = 1; i < total; i++) {
      espaco()
      tecla('1')
    }
    expect(screen.getByText('Você revisou 1 cartão.')).toBeTruthy()
    expect(regiao.isConnected).toBe(true)
  })
})
