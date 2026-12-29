// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Artigos } from './Artigos'

const artigo = { id: 'a', titulo: 'Sleep', revista: 'R', ano: 2024, url: 'https://doi.org/10.1/x', tipo: 'sem-revisao-por-pares', gratuito: true, temResumo: true }
const valor = { titulo: 'Sono e memória', materia: 'biologia', estudado: '40 adultos <b>', encontrado: 'Dormir ajuda.', limitacoes: '' }
const json = (d: unknown) => new Response(JSON.stringify(d))
let pedidos: { caminho: string; corpo: unknown; sinal?: AbortSignal | null }[] = []
let entender: () => Promise<Response>

function montar(itens: object[] = [artigo]) {
  pedidos = []
  vi.stubGlobal('fetch', (caminho: string, o: RequestInit = {}) => {
    pedidos.push({ caminho, corpo: o.body ? JSON.parse(String(o.body)) : undefined, sinal: o.signal })
    return caminho.startsWith('/api/pesquisa') ? Promise.resolve(json({ ok: true, valor: itens })) : entender()
  })
  render(<Artigos texto="sono" />)
}
const botao = () => screen.findByRole('button', { name: 'Entender este artigo' })
const aoServidor = () => pedidos.filter((p) => p.caminho === '/api/artigo/entender')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Entender este artigo', () => {
  it('avisa que é cobrado, um clique faz um pedido e mostra o resultado como texto, com o custo', async () => {
    let soltar!: (r: Response) => void
    entender = () => new Promise((r) => (soltar = r))
    montar()
    const b = await botao()
    expect(screen.getByText(/usa a sua conta de IA e é cobrado/)).toBeTruthy()
    expect(aoServidor()).toHaveLength(0)
    fireEvent.click(b)
    fireEvent.click(b)
    expect(aoServidor()).toEqual([expect.objectContaining({ corpo: { url: artigo.url, pedido: expect.any(String) } })])
    await act(async () => soltar(json({ ok: true, valor, custo: 0.03 })))
    expect(screen.getByRole('heading', { name: 'Sono e memória' })).toBeTruthy()
    expect(screen.getByText('40 adultos <b>')).toBeTruthy()
    expect(screen.getByText('Dormir ajuda.')).toBeTruthy()
    expect(screen.getByText('O resumo não declara limitações.')).toBeTruthy()
    expect(screen.getByText(/ainda não passou por revisão/i)).toBeTruthy()
    expect(screen.getByText(/cerca de US\$ 0,03/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Entender este artigo' })).toBeNull()
  })

  it('dá para cancelar; a falha aparece com o caminho para Conectar IA', async () => {
    entender = () => new Promise(() => {})
    montar()
    fireEvent.click(await botao())
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(aoServidor()[0]!.sinal!.aborted).toBe(true)
    entender = async () => json({ ok: false, erro: 'sem-conexao' })
    fireEvent.click(await botao())
    expect((await screen.findByRole('link', { name: 'Conectar IA' })).getAttribute('href')).toContain('/conectar')
  })

  it('sem resumo não há o botão', async () => {
    entender = async () => json({})
    montar([{ ...artigo, temResumo: false }])
    await screen.findByRole('link', { name: 'Sleep' })
    expect(screen.queryByRole('button', { name: 'Entender este artigo' })).toBeNull()
  })
})

describe('repetir a busca', () => {
  it('não derruba o pedido em andamento nem a explicação paga', async () => {
    let soltar!: (r: Response) => void
    entender = () => new Promise((r) => (soltar = r))
    pedidos = []
    vi.stubGlobal('fetch', (caminho: string, o: RequestInit = {}) => {
      pedidos.push({ caminho, sinal: o.signal, corpo: undefined })
      return caminho.startsWith('/api/pesquisa') ? Promise.resolve(json({ ok: true, valor: [artigo], incompleto: true })) : entender()
    })
    const { rerender } = render(<Artigos texto="sono" vez={0} />)
    fireEvent.click(await botao())
    await act(async () => rerender(<Artigos texto="sono" vez={1} />))
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
    expect(aoServidor()[0]!.sinal!.aborted).toBe(false)
    await act(async () => soltar(json({ ok: true, valor })))
    await act(async () => rerender(<Artigos texto="sono" vez={2} />))
    expect(screen.getByRole('heading', { name: 'Sono e memória' })).toBeTruthy()
  })
})
