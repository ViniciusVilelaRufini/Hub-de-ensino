// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'

const json = (dados: unknown) => new Response(JSON.stringify(dados))
let pedidos: string[]
let conectada: boolean

beforeEach(() => {
  localStorage.clear()
  pedidos = []
  conectada = false
  vi.stubGlobal('fetch', async (caminho: string) => {
    pedidos.push(caminho)
    const rota = new URL(caminho, 'http://hub').pathname
    if (rota === '/api/pergunta') return json({ ok: false, erro: 'sem-conexao' })
    if (rota === '/api/conexoes') return json(conectada ? [{ provedor: 'claude', modo: 'chave', final: 'AAAA', ativa: true }] : [])
    if (rota === '/api/conexoes/youtube') return json({ final: null })
    return json({ ok: true, valor: [] })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const abrir = (endereco: string) => {
  window.history.replaceState(null, '', endereco)
  return render(<App />)
}
const onde = () => window.location.pathname + window.location.search
const parte = () => within(screen.getByRole('region', { name: 'Resposta com fontes' }))

describe('a resposta com fontes na pesquisa', () => {
  it('só pede no clique, e a pergunta volta depois de Conectar IA', async () => {
    abrir('/pesquisar?q=juros+compostos')
    await act(async () => {})
    expect(pedidos.filter((p) => p === '/api/pergunta')).toEqual([])
    await act(async () => void fireEvent.click(parte().getByRole('button', { name: 'Responder com a IA' })))
    conectada = true
    await act(async () => void fireEvent.click(parte().getByRole('link', { name: 'Conectar IA' })))
    expect(onde()).toBe(`/conectar?voltar=${encodeURIComponent('/pesquisar?q=juros+compostos')}`)
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Voltar à pergunta' })))
    expect(onde()).toBe('/pesquisar?q=juros+compostos')
    expect(screen.getByRole('searchbox').getAttribute('value')).toBe('juros compostos')
  })

  it('a emergência aparece antes de tudo, sem clique', async () => {
    abrir('/pesquisar?q=meu+pai+está+com+dor+no+peito+agora')
    expect(screen.getByRole('alert').textContent).toContain('192')
    expect(pedidos.filter((p) => p === '/api/pergunta')).toEqual([])
    await act(async () => {})
  })

  it('assunto de saúde não dispara o aviso', async () => {
    abrir('/pesquisar?q=o+que+é+um+infarto')
    await act(async () => {})
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
