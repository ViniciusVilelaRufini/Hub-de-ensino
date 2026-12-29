// @vitest-environment jsdom
// Nada é cobrado sem um clique de propósito, dado com o aviso certo na tela.
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../../shared/exemplos'
import { App } from '../App'
import { comCalma } from '../cliqueCalmo'
import { guardados } from '../guardados'
import { cancelar, esquecerTranscricoes } from '../preparo'

const ID = 'ccccccccccc'
const legenda = { videoId: ID, titulo: 'Vídeo', duracao: 522, idioma: 'pt', temTempos: true, falas: [{ inicio: 48, texto: 'oi' }] }
const longa = { ...legenda, duracao: 3700 }
const json = (d: unknown) => new Response(JSON.stringify(d))
let rotas: Record<string, () => unknown>
let pedidos: string[]
let estado: 'guardada' | 'andando' | 'nova'

beforeEach(() => {
  localStorage.clear()
  pedidos = []
  estado = 'nova'
  rotas = {
    '/api/conexoes': () => json([{ provedor: 'claude', modo: 'chave', final: 'AAAA', ativa: true }]),
    '/api/legenda': () => json({ ok: true, valor: legenda }),
    '/api/aula/guardada': () => json({ estado }),
    '/api/aula': () => new Promise(() => {}),
  }
  vi.stubGlobal('fetch', async (caminho: string) => {
    pedidos.push(caminho)
    return rotas[caminho]?.() ?? json({ ok: false, erro: 'nada' })
  })
})
afterEach(() => {
  cleanup()
  cancelar()
  esquecerTranscricoes()
  vi.unstubAllGlobals()
})

async function abrir(endereco: string) {
  window.history.replaceState(null, '', endereco)
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  await act(async () => {})
}
const botao = (nome: string) => screen.getByRole('button', { name: nome }) as HTMLButtonElement
const clicar = async (nome: string, detail = 1) => act(async () => comCalma(() => fireEvent.click(botao(nome), { detail })))
const pagos = () => pedidos.filter((p) => p === '/api/aula').length
const comecou = () => pedidos.some((p) => p === '/api/aula' || p === '/api/legenda' || p === '/api/transcricao')
const guardar = () =>
  guardados.salvar({
    legenda, aula: aulaParada, nivel: 'curioso', momento: 'ao-vivo', parouEm: 0, terminou: false, respostas: {}, momentos: [],
    provedor: 'claude', atualizadoEm: '2026-12-28T10:00:00.000Z',
  })

/** Leva até cada botão que paga. */
const CAMINHOS: [string, () => Promise<unknown>][] = [
  ['Preparar a aula', () => abrir(`/preparar/${ID}`)],
  ['Refazer a aula', () => (guardar(), abrir(`/preparar/${ID}?refazer=1`))],
  [
    'Preparar mesmo assim',
    async () => {
      rotas['/api/legenda'] = () => json({ ok: true, valor: longa })
      await abrir(`/preparar/${ID}`)
      await clicar('Preparar a aula')
      await screen.findByText(/custar mais/)
    },
  ],
  [
    'Tentar de novo',
    async () => {
      rotas['/api/aula'] = () => new Response(JSON.stringify({ erro: 'indisponivel' }) + '\n')
      await abrir(`/preparar/${ID}`)
      await clicar('Preparar a aula')
      await screen.findByRole('alert')
    },
  ],
  ['Usar a transcrição', () => semLegenda()],
  ['Tentar ler de novo', () => semLegenda()],
  ['Começar', () => abrir(`/?link=${encodeURIComponent(`https://youtu.be/${ID}`)}`)],
]
async function semLegenda() {
  rotas['/api/legenda'] = () => json({ ok: false, erro: 'sem-legenda' })
  await abrir(`/preparar/${ID}`)
  await clicar('Preparar a aula')
  fireEvent.change(await screen.findByRole('textbox', { name: 'Transcrição do vídeo' }), { target: { value: '0:48 oi' } })
}

describe('o segundo clique de um clique duplo não paga', () => {
  it.each(CAMINHOS)('%s', async (nome, chegar) => {
    await chegar()
    pedidos = []
    await clicar(nome, 2)
    expect(comecou()).toBe(false)
    // Mais lento, ele se diz o primeiro: ainda chega junto com a tela.
    await act(async () => void fireEvent.click(botao(nome), { detail: 1 }))
    expect(comecou()).toBe(false)
    // O Enter segurado também não; um Enter novo, sim.
    const segurado = createEvent.keyDown(botao(nome), { key: 'Enter', repeat: true })
    fireEvent(botao(nome), segurado)
    expect(segurado.defaultPrevented).toBe(true)
    const novo = createEvent.keyDown(botao(nome), { key: 'Enter' })
    fireEvent(botao(nome), novo)
    expect(novo.defaultPrevented).toBe(false)
    await clicar(nome, 0)
    await waitFor(() => expect(comecou()).toBe(true))
  })

  it('no campo do Início, segurar Enter não envia de novo', async () => {
    await abrir('/')
    const segurado = createEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', repeat: true })
    fireEvent(screen.getByRole('textbox'), segurado)
    expect(segurado.defaultPrevented).toBe(true)
  })
})

describe('"sem custo" vale na hora do clique', () => {
  const SEM_CUSTO = /não custa nada|sem pagar de novo/
  const COBRADA = /uso é cobrado/

  it.each(['guardada', 'andando'] as const)('Preparar a aula, %s que deixou de ser: mostra o custo e só começa no clique seguinte', async (antes) => {
    estado = antes
    await abrir(`/preparar/${ID}`)
    expect(await screen.findByText(SEM_CUSTO)).toBeTruthy()
    estado = 'nova'
    await clicar('Preparar a aula')
    expect(screen.getByText(COBRADA)).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toMatch(/deixou de ser de graça/)
    expect(comecou()).toBe(false)
    // O aviso acabou de aparecer: o clique que já vinha não vale.
    await act(async () => void fireEvent.click(botao('Preparar a aula')))
    expect(comecou()).toBe(false)
    await clicar('Preparar a aula')
    await waitFor(() => expect(pagos()).toBe(1))
  })

  it('continua de graça: começa no primeiro clique', async () => {
    estado = 'guardada'
    await abrir(`/preparar/${ID}`)
    await screen.findByText(SEM_CUSTO)
    await clicar('Preparar a aula')
    await waitFor(() => expect(pagos()).toBe(1))
  })

  it('sem resposta na conferência: diz isso, mostra o custo e não começa', async () => {
    estado = 'guardada'
    await abrir(`/preparar/${ID}`)
    await screen.findByText(SEM_CUSTO)
    rotas['/api/aula/guardada'] = () => Promise.reject(new TypeError('rede'))
    await clicar('Preparar a aula')
    expect(screen.getByRole('alert').textContent).toMatch(/falar com o servidor/)
    expect(screen.getByText(COBRADA)).toBeTruthy()
    expect(comecou()).toBe(false)
  })

  it('voltar à janela pergunta de novo', async () => {
    estado = 'guardada'
    await abrir(`/preparar/${ID}`)
    await screen.findByText(SEM_CUSTO)
    estado = 'nova'
    await act(async () => void window.dispatchEvent(new Event('focus')))
    expect(screen.getByText(COBRADA)).toBeTruthy()
  })

  it('vale também em "Preparar mesmo assim" e em "Tentar de novo"', async () => {
    rotas['/api/legenda'] = () => json({ ok: true, valor: longa })
    rotas['/api/aula'] = () => new Response(JSON.stringify({ erro: 'indisponivel' }) + '\n')
    estado = 'guardada'
    await abrir(`/preparar/${ID}`)
    await screen.findByText(SEM_CUSTO)
    await clicar('Preparar a aula')
    for (const nome of ['Preparar mesmo assim', 'Tentar de novo']) {
      estado = 'guardada'
      await act(async () => void window.dispatchEvent(new Event('focus')))
      expect(await screen.findByText(SEM_CUSTO)).toBeTruthy()
      estado = 'nova'
      const antes = pagos()
      await clicar(nome)
      expect(screen.getByText(COBRADA)).toBeTruthy()
      expect(pagos()).toBe(antes)
      await clicar(nome)
      await waitFor(() => expect(pagos()).toBe(antes + 1))
      await screen.findByRole('button', { name: 'Tentar de novo' })
    }
  })

  it('desistir durante a conferência não gera', async () => {
    rotas['/api/legenda'] = () => json({ ok: true, valor: longa })
    estado = 'guardada'
    await abrir(`/preparar/${ID}`)
    await screen.findByText(SEM_CUSTO)
    await clicar('Preparar a aula')
    await screen.findByText(SEM_CUSTO)
    let soltar!: (r: Response) => void
    rotas['/api/aula/guardada'] = () => new Promise<Response>((r) => (soltar = r))
    await clicar('Preparar mesmo assim')
    await clicar('Cancelar')
    await act(async () => soltar(json({ estado: 'guardada' })))
    expect(pagos()).toBe(0)
  })
})

describe('o aviso do gasto em cada botão que paga', () => {
  it.each(CAMINHOS)('%s', async (_, chegar) => {
    await chegar()
    expect(screen.getAllByText(/uso é cobrado/).length).toBeGreaterThan(0)
  })

  it('refazer que falhou não diz que é de graça', async () => {
    estado = 'guardada'
    guardar()
    rotas['/api/aula'] = () => new Response(JSON.stringify({ erro: 'indisponivel' }) + '\n')
    await abrir(`/preparar/${ID}?refazer=1`)
    await clicar('Refazer a aula')
    await screen.findByRole('alert')
    await act(async () => {})
    expect(screen.queryByText(/não custa nada/)).toBeNull()
    expect(screen.getByText(/uso é cobrado/)).toBeTruthy()
  })
})

it('Preparar a aula não empilha no histórico o endereço já aberto', async () => {
  await abrir(`/preparar/${ID}`)
  const quantos = window.history.length
  await clicar('Preparar a aula')
  await waitFor(() => expect(pagos()).toBe(1))
  expect(window.history.length).toBe(quantos)
})
