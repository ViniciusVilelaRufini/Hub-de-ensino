// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercicio } from './montar'
import { Praticar } from './Praticar'

const ORDENAR: Exercicio = { id: 'o', cenaId: 'c1', assunto: 'Bolo', tipo: 'ordenar', certos: ['misturar', 'assar', 'comer'], pecas: ['comer', 'misturar', 'assar'] }
const CICLO: Exercicio = { id: 'c', cenaId: 'c2', assunto: 'Água', tipo: 'ordenar', ciclo: true, certos: ['sobe', 'esfria', 'chove'], pecas: ['esfria', 'sobe', 'chove'] }
const AGRUPAR: Exercicio = {
  id: 'g', cenaId: 'c3', assunto: 'Bichos', tipo: 'agrupar',
  grupos: [{ nome: 'Aves', itens: ['pato', 'galo'] }, { nome: 'Peixes', itens: ['pacu'] }],
  pecas: ['pacu', 'pato', 'galo'],
}
const PARES = ['um', 'dois', 'três', 'quatro'].map((t, i) => ({ termo: t, significado: `número ${i + 1}`, cenaId: `cena-${t}` }))
const LIGAR: Exercicio = { id: 'l', cenaId: 'cena-um', assunto: 'Palavras', tipo: 'ligar', pares: PARES, pecas: ['número 3', 'número 1', 'número 4', 'número 2'] }

const reduzir = () => vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
beforeEach(reduzir)
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function abrir(...exercicios: Exercicio[]) {
  const aoResponder = vi.fn()
  const aoVerCena = vi.fn()
  const tela = render(<Praticar exercicios={exercicios} aoResponder={aoResponder} aoVerCena={aoVerCena} />)
  return { ...tela, aoResponder, aoVerCena, usuario: userEvent.setup() }
}
type Usuario = ReturnType<typeof userEvent.setup>
const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome })
const conferir = () => botao('Conferir') as HTMLButtonElement
const focar = (nome: string | RegExp) => act(() => botao(nome).focus())
const ordem = () => within(screen.getByRole('list', { name: 'Sua ordem' })).getAllByRole('button').map((b) => b.querySelector('.peca-texto')!.textContent)

async function resolverOrdem(usuario: Usuario) {
  focar(/^comer/)
  await usuario.keyboard('{Enter}{ArrowDown}{ArrowDown}{Enter}')
}
async function resolverGrupos(usuario: Usuario) {
  focar(/^pacu/)
  await usuario.keyboard('{Enter}{ArrowRight}{ArrowRight}{Enter}')
  focar(/^pato/)
  await usuario.keyboard('{Enter}{ArrowRight}{Enter}')
  focar(/^galo/)
  await usuario.keyboard('{Enter}{ArrowRight}{Enter}')
}
async function ligar(usuario: Usuario, termo: string, significado: string) {
  focar(new RegExp(`^${termo}\\b`))
  await usuario.keyboard('{Enter}')
  for (let i = 0; i < 4 && !document.activeElement!.textContent!.includes(significado); i++) await usuario.keyboard('{ArrowDown}')
  await usuario.keyboard('{Enter}')
}

describe('resolver só com o teclado', () => {
  it('ordenar', async () => {
    const { usuario, aoResponder } = abrir(ORDENAR)
    expect(conferir().disabled).toBe(true)
    await resolverOrdem(usuario)
    expect(ordem()).toEqual(['misturar', 'assar', 'comer'])
    expect(document.activeElement).toBe(botao(/^comer/))
    focar('Conferir')
    await usuario.keyboard('{Enter}')
    expect(screen.getByRole('status').textContent).toContain('Isso mesmo')
    expect(aoResponder).toHaveBeenCalledExactlyOnceWith('o', true)
    // O foco fica no mesmo botão, que agora continua.
    await usuario.keyboard('{Enter}')
    expect(screen.getByRole('heading', { name: 'Você acertou 1 de 1' })).toBe(document.activeElement)
  })

  it('agrupar', async () => {
    const { usuario, aoResponder } = abrir(AGRUPAR)
    await resolverGrupos(usuario)
    expect(within(screen.getByRole('group', { name: 'Aves' })).getByText('pato')).toBeTruthy()
    await usuario.click(conferir())
    expect(aoResponder).toHaveBeenCalledWith('g', true)
  })

  it('ligar', async () => {
    const { usuario, aoResponder } = abrir(LIGAR)
    for (const p of PARES) {
      expect(conferir().disabled).toBe(true)
      await ligar(usuario, p.termo, p.significado)
    }
    await usuario.click(conferir())
    expect(aoResponder).toHaveBeenCalledWith('l', true)
  })

  it('Esc devolve a peça para onde estava', async () => {
    const { usuario } = abrir(ORDENAR)
    focar(/^comer/)
    await usuario.keyboard('{Enter}{ArrowDown}{Escape}')
    expect(ordem()).toEqual(['comer', 'misturar', 'assar'])
    expect(botao(/^comer/).getAttribute('aria-pressed')).toBe('false')
  })
})

describe('tocar na peça e no destino', () => {
  it('ordenar', async () => {
    const { usuario } = abrir(ORDENAR)
    await usuario.click(botao(/^comer/))
    await usuario.click(botao(/^assar/))
    expect(ordem()).toEqual(['misturar', 'assar', 'comer'])
  })
  it('agrupar: no grupo, e de volta para as soltas', async () => {
    const { usuario } = abrir(AGRUPAR)
    await usuario.click(botao(/^pacu/))
    await usuario.click(botao(/^Peixes/))
    expect(within(screen.getByRole('group', { name: 'Peixes' })).getByText('pacu')).toBeTruthy()
    await usuario.click(botao(/^pacu/))
    await usuario.click(screen.getByRole('group', { name: 'Peças soltas' }))
    expect(within(screen.getByRole('group', { name: 'Peças soltas' })).getByText('pacu')).toBeTruthy()
  })
  it('ligar: dos dois lados, e uma ligação nova desfaz a antiga', async () => {
    const { usuario } = abrir(LIGAR)
    await usuario.click(botao(/^um\b/))
    await usuario.click(botao(/^número 2/))
    await usuario.click(botao(/^número 2/))
    await usuario.click(botao(/^dois\b/))
    expect(botao(/^dois\b/).getAttribute('aria-label')).toContain('ligada a número 2')
    expect(botao(/^um\b/).getAttribute('aria-label')).not.toContain('ligada')
  })
})

describe('retorno', () => {
  it('no ciclo, qualquer ponto de partida vale', async () => {
    const { usuario, aoResponder } = abrir(CICLO)
    // esfria, chove, sobe
    await usuario.click(botao(/^sobe/))
    await usuario.click(botao(/^chove/))
    expect(ordem()).toEqual(['esfria', 'chove', 'sobe'])
    await usuario.click(conferir())
    expect(aoResponder).toHaveBeenCalledWith('c', true)
  })

  it('errado: mostra a resposta, marca só quem estava fora e "Ver na aula" leva à cena', async () => {
    const { usuario, aoResponder, aoVerCena, container } = abrir(ORDENAR)
    await usuario.click(botao(/^comer/))
    await usuario.click(botao(/^misturar/))
    await usuario.click(conferir())
    expect(aoResponder).toHaveBeenCalledWith('o', false)
    const falado = screen.getByRole('status').textContent!
    expect(falado).toContain('Ainda não')
    expect(falado).toMatch(/misturar.*assar.*comer/)
    expect(ordem()).toEqual(['misturar', 'assar', 'comer'])
    expect(container.querySelectorAll('.fora .peca-texto')).toHaveLength(1)
    await usuario.click(botao('Ver na aula'))
    expect(aoVerCena).toHaveBeenCalledWith('c1')
  })

  it('ligar errado leva à cena do termo errado', async () => {
    const { usuario, aoVerCena } = abrir(LIGAR)
    await ligar(usuario, 'um', 'número 1')
    await ligar(usuario, 'dois', 'número 3')
    await ligar(usuario, 'três', 'número 2')
    await ligar(usuario, 'quatro', 'número 4')
    await usuario.click(conferir())
    await usuario.click(botao('Ver na aula'))
    expect(aoVerCena).toHaveBeenCalledWith('cena-dois')
  })

  it('quem errou vê de novo no fim, uma vez só', async () => {
    const { usuario, aoResponder } = abrir(ORDENAR, CICLO)
    const errar = async () => {
      await usuario.click(botao(/^comer/))
      await usuario.click(botao(/^misturar/))
      await usuario.click(conferir())
      await usuario.click(botao('Continuar'))
    }
    await errar()
    await usuario.click(botao(/^sobe/))
    await usuario.click(botao(/^chove/))
    await usuario.click(conferir())
    await usuario.click(botao('Continuar'))
    expect(screen.getByText('De novo: 1 de 1')).toBeTruthy()
    await errar()
    expect(screen.getByRole('heading', { name: 'Você acertou 1 de 2' })).toBeTruthy()
    expect(aoResponder.mock.calls).toEqual([['o', false], ['c', true], ['o', false]])
  })

  it('depois de conferir, as peças não andam mais', async () => {
    const { usuario } = abrir(ORDENAR)
    await resolverOrdem(usuario)
    await usuario.click(conferir())
    focar(/^comer/)
    await usuario.keyboard('{Enter}{ArrowUp}')
    expect(ordem()).toEqual(['misturar', 'assar', 'comer'])
  })

  it('com movimento, balança antes e só então mostra a resposta; reduzido, mostra na hora', async () => {
    vi.unstubAllGlobals()
    vi.useFakeTimers()
    abrir(ORDENAR)
    fireEvent.click(botao(/^comer/))
    fireEvent.click(botao(/^misturar/))
    fireEvent.click(conferir())
    expect(ordem()).toEqual(['misturar', 'comer', 'assar'])
    act(() => void vi.advanceTimersByTime(600))
    expect(ordem()).toEqual(['misturar', 'assar', 'comer'])
  })
})

describe('o fim', () => {
  it('a comemoração pode ser pulada', async () => {
    vi.unstubAllGlobals()
    const { usuario, container } = abrir(ORDENAR)
    await resolverOrdem(usuario)
    await usuario.click(conferir())
    await usuario.click(botao('Continuar'))
    expect(container.querySelector('.festa.andando')).toBeTruthy()
    await usuario.keyboard('a')
    expect(container.querySelector('.festa.andando')).toBeNull()
    expect(container.querySelector('.festa')).toBeTruthy()
  })
  it('com movimento reduzido já nasce pronta', async () => {
    const { usuario, container } = abrir(ORDENAR)
    await resolverOrdem(usuario)
    await usuario.click(conferir())
    await usuario.click(botao('Continuar'))
    expect(container.querySelector('.festa.andando')).toBeNull()
  })
})

describe('arrastar', () => {
  /** O jsdom não mede nada: cada peça da lista tem 50 px, uma embaixo da outra. */
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const linha = this.closest('li')
      const i = linha ? [...linha.parentElement!.children].indexOf(linha) : 0
      return new DOMRect(0, 200 + i * 60, 300, 50)
    })
  })
  afterEach(() => vi.restoreAllMocks())
  const ponteiro = { pointerId: 1, isPrimary: true, button: 0 }
  // O jsdom não tem PointerEvent completo; o MouseEvent leva as coordenadas.
  const enviar = (alvo: Element, tipo: string, x: number, y: number) => {
    const e = new MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
    Object.assign(e, { pointerId: ponteiro.pointerId })
    Object.defineProperty(e, 'isPrimary', { value: true })
    fireEvent(alvo, e)
  }

  it('a peça vai para onde foi solta, e o clique que vem depois não a levanta', () => {
    abrir(ORDENAR)
    const comer = botao(/^comer/)
    enviar(comer, 'pointerdown', 50, 225)
    enviar(comer, 'pointermove', 50, 345)
    expect(comer.className).toContain('na-mao')
    enviar(comer, 'pointerup', 50, 345)
    fireEvent.click(comer)
    expect(ordem()).toEqual(['misturar', 'assar', 'comer'])
    expect(botao(/^comer/).getAttribute('aria-pressed')).toBe('false')
  })

  it('cancelar o gesto deixa tudo como estava', () => {
    abrir(ORDENAR)
    const comer = botao(/^comer/)
    enviar(comer, 'pointerdown', 50, 225)
    enviar(comer, 'pointermove', 50, 345)
    enviar(comer, 'pointercancel', 50, 345)
    expect(ordem()).toEqual(['comer', 'misturar', 'assar'])
    expect(conferir().disabled).toBe(true)
  })
})
