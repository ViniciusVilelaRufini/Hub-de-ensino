// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParabola, aulaParada } from '../../shared/exemplos'
import { App } from '../App'
import { comCalma } from '../cliqueCalmo'
import { guardados } from '../guardados'
import { cancelar } from '../preparo'
import { navegar } from '../rota'

const ID = 'ssssssssssS'
const legenda = { videoId: ID, titulo: 'Vídeo', duracao: 522, idioma: 'pt', temTempos: true, falas: [{ inicio: 1, texto: 'oi' }] }
const json = (d: unknown) => new Response(JSON.stringify(d))
let sinal: AbortSignal
let pedidosDeAula: number
let enviar: (linha: object) => Promise<void>

beforeEach(() => {
  localStorage.clear()
  pedidosDeAula = 0
  vi.stubGlobal('fetch', async (caminho: string, o: RequestInit = {}) => {
    if (caminho === '/api/conexoes') return json([{ provedor: 'claude', modo: 'chave', final: 'AAAA', ativa: true }])
    if (caminho === '/api/legenda') return json({ ok: true, valor: legenda })
    if (caminho !== '/api/aula') return json({ ok: false, erro: 'video-indisponivel' })
    pedidosDeAula++
    sinal = o.signal!
    let controle!: ReadableStreamDefaultController<Uint8Array>
    const corpo = new ReadableStream<Uint8Array>({ start: (c) => void (controle = c) })
    enviar = (l) => act(async () => void controle.enqueue(new TextEncoder().encode(`${JSON.stringify(l)}\n`)))
    return new Response(corpo)
  })
})
afterEach(() => {
  cleanup()
  cancelar()
  vi.unstubAllGlobals()
})

const voltar = () =>
  act(async () => {
    window.history.replaceState(null, '', '/')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
async function gerando() {
  window.history.replaceState(null, '', '/')
  render(<App />)
  fireEvent.change(screen.getByRole('textbox', { name: /quer aprender/ }), { target: { value: `https://youtu.be/${ID}` } })
  comCalma(() => fireEvent.click(screen.getByRole('button', { name: 'Começar' })))
  await waitFor(() => expect(pedidosDeAula).toBe(1))
}

describe('Voltar do navegador durante uma geração paga', () => {
  it('não cancela: avisa, deixa voltar ou cancelar, sem prender', async () => {
    await gerando()
    await voltar()
    expect(window.location.pathname).toBe('/')
    expect(sinal.aborted).toBe(false)
    expect(screen.getByRole('status', { name: 'Aula em preparação' }).textContent).toContain('continua sendo preparada')
    fireEvent.click(screen.getByRole('link', { name: 'Voltar à preparação' }))
    expect(window.location.pathname).toBe(`/preparar/${ID}`)
    expect(screen.queryByRole('status', { name: 'Aula em preparação' })).toBeNull()
    await voltar()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar a preparação' }))
    expect(sinal.aborted).toBe(true)
  })

  it('a que termina longe da tela é guardada e oferecida', async () => {
    await gerando()
    await voltar()
    await enviar({ aula: aulaParada, uso: { entrada: 1, saida: 1 }, custo: 0.1 })
    await screen.findByText(/A aula ficou pronta/)
    expect(guardados.ler(ID)).not.toBeNull()
    expect(window.location.pathname).toBe('/')
    expect(screen.getByRole('link', { name: 'Abrir a aula' }).getAttribute('href')).toBe(`/assistir/${ID}`)
  })

  it('"Abrir a aula" já nessa aula mostra a versão nova', async () => {
    await gerando()
    guardados.salvar({
      legenda, aula: aulaParabola, nivel: 'curioso', momento: 'ao-vivo', parouEm: 0, terminou: false,
      respostas: {}, momentos: [], provedor: 'claude', atualizadoEm: new Date().toISOString(),
    })
    await act(async () => navegar(`/assistir/${ID}`))
    expect(screen.getByText(/identificado: Matemática/)).toBeTruthy()
    await enviar({ aula: aulaParada, uso: { entrada: 1, saida: 1 }, custo: 0.1 })
    fireEvent.click(await screen.findByRole('link', { name: 'Abrir a aula' }))
    expect(screen.getByText(/identificado: Saúde/)).toBeTruthy()
    expect(screen.queryByText(/identificado: Matemática/)).toBeNull()
    // O aviso se desfaz logo depois do clique: que isso não caia no próximo teste.
    await act(async () => void (await new Promise((r) => setTimeout(r))))
  })

  it('começar outra não cancela a que está em curso sem a pessoa confirmar', async () => {
    await gerando()
    await voltar()
    await act(async () => navegar('/'))
    fireEvent.change(screen.getByRole('textbox', { name: /quer aprender/ }), { target: { value: 'https://youtu.be/ttttttttttT' } })
    await act(async () => comCalma(() => fireEvent.click(screen.getByRole('button', { name: 'Começar' }))))
    expect(window.location.pathname).toBe('/preparar/ttttttttttT')
    expect(sinal.aborted).toBe(false)
    expect(pedidosDeAula).toBe(1)
    expect(screen.getByRole('button', { name: 'Preparar a aula' })).toBeTruthy()
    expect(screen.getByRole('status', { name: 'Aula em preparação' }).textContent).toContain('cancela esta')
  })
})
