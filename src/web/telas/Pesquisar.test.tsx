// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'

const tema = { id: 'abc123', titulo: 'Fotossíntese na folha', texto: { curioso: 'A planta faz comida com luz.', estudante: 'longo' }, termos: [{ termo: 'clorofila', significado: 'pigmento verde' }], videoId: 'bbbbbbbbbbb' }
const video = { videoId: 'aaaaaaaaaaa', titulo: '<img src=x onerror=alert(1)>', canal: 'Canal', duracao: 605, capa: 'https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg' }
const json = (dados: unknown) => new Response(JSON.stringify(dados), { headers: { 'content-type': 'application/json' } })

let pedidos: string[]
let rotas: Record<string, (url: URL) => unknown>

beforeEach(() => {
  localStorage.clear()
  pedidos = []
  rotas = {
    '/api/pesquisa/hub': () => json({ ok: true, valor: [tema] }),
    '/api/pesquisa/videos': () => json({ ok: true, valor: [video] }),
    '/api/pesquisa/artigos': () => json({ ok: true, valor: [] }),
    '/api/conexoes': () => json([]),
    '/api/video': () => json({ ok: false, erro: 'video-indisponivel' }),
  }
  vi.stubGlobal('fetch', async (caminho: string) => {
    pedidos.push(caminho)
    const url = new URL(caminho, 'http://hub')
    return rotas[url.pathname]!(url)
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function abrir(endereco: string) {
  window.history.replaceState(null, '', endereco)
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
const onde = () => window.location.pathname + window.location.search
const parte = (nome: string) => within(screen.getByRole('region', { name: nome }))
const fora = () => screen.getByRole('link', { name: 'Buscar no YouTube' })

describe('o campo do início', () => {
  const enviar = (texto: string) => {
    fireEvent.change(screen.getByRole('textbox', { name: /escreva um assunto ou cole um link/i }), { target: { value: texto } })
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }))
  }

  it('assunto leva à pesquisa; link de outro site e campo vazio avisam', () => {
    abrir('/')
    enviar('  ')
    expect(screen.getByText(/Escreva um assunto ou cole um link antes/)).toBeTruthy()
    enviar('https://vimeo.com/1')
    expect(screen.getByText('Este link não é de um vídeo do YouTube.')).toBeTruthy()
    expect(pedidos).toEqual([])
    enviar('juros compostos')
    expect(onde()).toBe('/pesquisar?q=juros+compostos')
  })
})

describe('Pesquisar', () => {
  it('mostra o hub e os vídeos, e o texto do YouTube é só texto', async () => {
    abrir('/pesquisar?q=fotossíntese')
    expect(document.title).toBe('Pesquisa · Hub de ensino')
    await screen.findByText(video.titulo)
    expect(document.querySelector('img[src="x"]')).toBeNull()
    expect(parte('No seu hub').getByText('A planta faz comida com luz.')).toBeTruthy()
    expect(parte('No seu hub').getByText(/clorofila/)).toBeTruthy()
    expect(parte('Vídeos').getByText(/10:05/)).toBeTruthy()
    expect(parte('Vídeos').getByRole('link', { name: `Estudar este vídeo: ${video.titulo}` }).getAttribute('href')).toBe(
      '/preparar/aaaaaaaaaaa?nivel=curioso&momento=ao-vivo',
    )
  })

  it('clicar num vídeo abre a Preparação, que não gasta sozinha', async () => {
    abrir('/pesquisar?q=luz')
    fireEvent.click(await screen.findByRole('link', { name: /Estudar este vídeo/ }))
    expect(screen.getByRole('button', { name: 'Preparar a aula' })).toBeTruthy()
    await act(async () => {})
    expect(pedidos.some((p) => p.startsWith('/api/aula') || p.startsWith('/api/legenda'))).toBe(false)
  })

  it.each([
    ['sem-chave', /guarde uma chave gratuita/],
    ['limite', /limite de buscas de hoje/],
    ['chave-recusada', /recusou a chave/],
    ['indisponivel', /Não deu para buscar/],
  ])('%s: explica e oferece buscar no próprio YouTube; o hub continua', async (erro, texto) => {
    rotas['/api/pesquisa/videos'] = () => json({ ok: false, erro })
    abrir('/pesquisar?q=funções e gráficos')
    expect(await screen.findByText(texto)).toBeTruthy()
    expect(fora().getAttribute('href')).toBe('https://www.youtube.com/results?search_query=fun%C3%A7%C3%B5es%20e%20gr%C3%A1ficos')
    expect(fora().getAttribute('target')).toBe('_blank')
    expect(fora().getAttribute('rel')).toBe('noopener noreferrer')
    expect(parte('No seu hub').getByText(tema.titulo)).toBeTruthy()
  })

  it('uma parte que falha não afeta a outra, e cada uma carrega no seu tempo', async () => {
    rotas['/api/pesquisa/hub'] = () => Promise.reject(new Error('rede'))
    let soltar!: (r: Response) => void
    rotas['/api/pesquisa/videos'] = () => new Promise<Response>((r) => (soltar = r))
    abrir('/pesquisar?q=luz')
    expect(await screen.findByText('Não deu para procurar no seu hub.')).toBeTruthy()
    expect(parte('Vídeos').getByText('Buscando vídeos…')).toBeTruthy()
    await act(async () => soltar(json({ ok: true, valor: [] })))
    expect(await screen.findByText('Nenhum vídeo encontrado.')).toBeTruthy()
    expect(fora()).toBeTruthy()
  })

  it('a falha dos artigos não afeta o hub nem os vídeos', async () => {
    rotas['/api/pesquisa/artigos'] = () => Promise.reject(new Error('rede'))
    abrir('/pesquisar?q=luz')
    expect(await screen.findByText('Não deu para buscar os artigos agora.')).toBeTruthy()
    expect(parte('Vídeos').getByText(video.titulo)).toBeTruthy()
    expect(parte('No seu hub').getByText(tema.titulo)).toBeTruthy()
  })

  it('a resposta de uma busca antiga não substitui a nova', async () => {
    const soltar: Record<string, (r: Response) => void> = {}
    rotas['/api/pesquisa/videos'] = (url) => new Promise<Response>((r) => (soltar[url.searchParams.get('q')!] = r))
    abrir('/pesquisar?q=antiga')
    const campo = screen.getByRole('searchbox', { name: 'Assunto ou dúvida' })
    fireEvent.change(campo, { target: { value: 'nova' } })
    expect(pedidos.some((p) => p.includes('q=nova'))).toBe(false)
    fireEvent.submit(campo.closest('form')!)
    await act(async () => soltar['nova']!(json({ ok: true, valor: [{ ...video, titulo: 'Da busca nova' }] })))
    await act(async () => soltar['antiga']!(json({ ok: true, valor: [{ ...video, titulo: 'Da busca antiga' }] })))
    expect(screen.getByText('Da busca nova')).toBeTruthy()
    expect(screen.queryByText('Da busca antiga')).toBeNull()
  })

  it('um link colado aqui vai para o vídeo; sem pergunta, não busca nada', async () => {
    abrir('/pesquisar')
    expect(pedidos).toEqual([])
    const campo = screen.getByRole('searchbox', { name: 'Assunto ou dúvida' })
    fireEvent.change(campo, { target: { value: 'https://youtu.be/aaaaaaaaaaa' } })
    fireEvent.submit(campo.closest('form')!)
    await waitFor(() => expect(window.location.pathname).toBe('/preparar/aaaaaaaaaaa'))
  })
})
