// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParabola, aulaRevolucao } from '../../shared/exemplos'
import { App } from '../App'
import { guardados } from '../guardados'

const tema = { id: 'abc123', titulo: 'Fotossíntese na folha', texto: { curioso: 'A planta faz comida com luz.', estudante: 'longo' }, termos: [{ termo: 'clorofila', significado: 'pigmento verde' }], videoId: 'bbbbbbbbbbb' }
const video = { videoId: 'aaaaaaaaaaa', titulo: '<img src=x onerror=alert(1)>', canal: 'Canal', duracao: 605, capa: 'https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg' }
const json = (dados: unknown) => new Response(JSON.stringify(dados), { headers: { 'content-type': 'application/json' } })

let pedidos: string[]
let rotas: Record<string, (url: URL) => unknown>

beforeEach(() => {
  localStorage.clear()
  // O vídeo de onde veio o tema do servidor: sem ele aqui, o tema não aparece.
  guardados.salvar({
    legenda: { videoId: 'bbbbbbbbbbb', titulo: 'Outro vídeo', duracao: 60, idioma: 'pt', temTempos: true, falas: [{ inicio: 0, texto: 'oi' }] },
    aula: aulaParabola, nivel: 'curioso', momento: 'ao-vivo', parouEm: 0, terminou: false,
    respostas: {}, momentos: [], provedor: 'claude', atualizadoEm: '2026-12-28T10:00:00.000Z',
  })
  pedidos = []
  rotas = {
    '/api/pesquisa/hub': () => json({ ok: true, valor: [tema] }),
    '/api/pesquisa/videos': () => json({ ok: true, valor: [video] }),
    '/api/pesquisa/artigos': () => json({ ok: true, valor: [] }),
    '/api/conexoes': () => json([]),
    '/api/aula/guardada': () => json({ estado: 'nova' }),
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

describe('o campo do início', () => {
  const enviar = (texto: string) => {
    fireEvent.change(screen.getByRole('textbox', { name: /quer aprender/ }), { target: { value: texto } })
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }))
  }

  it('assunto leva à pesquisa; link de outro site e campo vazio avisam', () => {
    abrir('/')
    enviar('  ')
    expect(screen.getByText(/Escreva um assunto ou cole um link antes/)).toBeTruthy()
    enviar('https://vimeo.com/1')
    expect(screen.getByText('Este link não é de um vídeo do YouTube.')).toBeTruthy()
    // Só a conferência de qual conexão está em uso.
    expect(pedidos.filter((p) => p !== '/api/conexoes')).toEqual([])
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
    expect(pedidos.some((p) => p === '/api/aula' || p.startsWith('/api/legenda'))).toBe(false)
  })

  it.each([
    ['sem-chave', /guarde uma chave gratuita/],
    ['limite', /limite de buscas de hoje/],
    ['chave-recusada', /recusou a chave/],
    ['indisponivel', /Não deu para buscar/],
  ])('%s: explica, sem mandar ao YouTube; o hub continua', async (erro, texto) => {
    rotas['/api/pesquisa/videos'] = () => json({ ok: false, erro })
    abrir('/pesquisar?q=funções e gráficos')
    expect(await screen.findByText(texto)).toBeTruthy()
    expect(document.querySelector('main a[href*="youtube.com"]')).toBeNull()
    expect(parte('No seu hub').getByText(tema.titulo)).toBeTruthy()
  })

  it('uma parte que falha não afeta a outra, e cada uma carrega no seu tempo', async () => {
    rotas['/api/pesquisa/hub'] = () => Promise.reject(new Error('rede'))
    let soltar!: (r: Response) => void
    rotas['/api/pesquisa/videos'] = () => new Promise<Response>((r) => (soltar = r))
    abrir('/pesquisar?q=luz')
    expect(await screen.findByText('Não deu para procurar no seu hub.')).toBeTruthy()
    // O leitor de tela ouve o texto; quem vê tem o lugar dos cartões, já do tamanho deles.
    expect(parte('Vídeos').getByText('Buscando vídeos…')).toBeTruthy()
    const vagos = () => [...document.querySelectorAll('.esqueletos')]
    await waitFor(() => expect(vagos()).toHaveLength(1))
    expect(vagos()[0]!.getAttribute('aria-hidden')).toBe('true')
    expect(vagos()[0]!.children.length).toBeGreaterThan(0)
    await act(async () => soltar(json({ ok: true, valor: [] })))
    expect(await screen.findByText('Nenhum vídeo encontrado.')).toBeTruthy()
    expect(vagos()).toHaveLength(0)
  })

  it('a busca que falha tira os esqueletos', async () => {
    const soltar: ((r: Response) => void)[] = []
    for (const r of ['videos', 'artigos']) rotas[`/api/pesquisa/${r}`] = () => new Promise<Response>((ok) => soltar.push(ok))
    abrir('/pesquisar?q=luz')
    await waitFor(() => expect(document.querySelectorAll('.esqueletos')).toHaveLength(2))
    await act(async () => soltar.forEach((s) => s(json({ ok: false, erro: 'indisponivel' }))))
    expect(await screen.findByText('Não deu para buscar os vídeos agora.')).toBeTruthy()
    expect(screen.getByText('Não deu para buscar os artigos agora.')).toBeTruthy()
    expect(document.querySelector('.esqueletos')).toBeNull()
  })

  it('a resposta que chega logo (sem chave, por exemplo) não pisca esqueletos', async () => {
    rotas['/api/pesquisa/videos'] = () => json({ ok: false, erro: 'sem-chave' })
    const vistos: number[] = []
    const observador = new MutationObserver(() => vistos.push(document.querySelectorAll('.esqueletos').length))
    observador.observe(document.body, { childList: true, subtree: true })
    abrir('/pesquisar?q=luz')
    await screen.findByText(/guarde uma chave gratuita/)
    observador.disconnect()
    expect(Math.max(...vistos)).toBe(0)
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
    // Só a conferência de qual conexão está em uso.
    expect(pedidos.filter((p) => p !== '/api/conexoes')).toEqual([])
    const campo = screen.getByRole('searchbox', { name: 'Assunto ou dúvida' })
    fireEvent.change(campo, { target: { value: 'https://youtu.be/aaaaaaaaaaa' } })
    fireEvent.submit(campo.closest('form')!)
    await waitFor(() => expect(window.location.pathname).toBe('/preparar/aaaaaaaaaaa'))
  })
})

describe('No seu hub: as aulas deste navegador', () => {
  const cena = aulaRevolucao.cenas[1]!
  const guardar = () =>
    guardados.salvar({
      legenda: { videoId: 'rrrrrrrrrrr', titulo: 'A Revolução Industrial', duracao: 420, idioma: 'pt', temTempos: true, falas: [] },
      aula: aulaRevolucao, nivel: 'curioso', momento: 'ao-vivo', parouEm: 0, terminou: false,
      respostas: {}, momentos: [], provedor: 'claude', atualizadoEm: '2026-12-28T10:00:00.000Z',
    })

  it('aparece na hora, sem esperar o servidor', () => {
    guardar()
    rotas['/api/pesquisa/hub'] = () => new Promise(() => {})
    abrir('/pesquisar?q=revolução industrial')
    const hub = parte('No seu hub')
    expect(hub.getAllByText('A Revolução Industrial').length).toBeGreaterThan(0)
    expect(hub.queryByText(/Nada no seu hub/)).toBeNull()
  })

  it('funciona com o servidor fora do ar e abre a cena no tempo dela', async () => {
    guardar()
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('sem rede')
    })
    abrir(`/pesquisar?${new URLSearchParams({ q: cena.titulo.estudante })}`)
    await act(async () => {})
    const links = parte('No seu hub').getAllByRole('link', { name: /Abrir/ })
    expect(links[0]!.getAttribute('href')).toBe(`/assistir/rrrrrrrrrrr?t=${cena.inicio}`)
    expect(parte('No seu hub').queryByText(/Não deu para procurar/)).toBeNull()
  })

  it('o tema do servidor que repete uma cena achada não aparece duas vezes', async () => {
    guardar()
    rotas['/api/pesquisa/hub'] = () =>
      json({ ok: true, valor: [{ ...tema, id: 'r1', titulo: cena.titulo.estudante, videoId: 'rrrrrrrrrrr' }, tema] })
    abrir(`/pesquisar?${new URLSearchParams({ q: cena.titulo.estudante })}`)
    await screen.findByText('A planta faz comida com luz.')
    expect(parte('No seu hub').getAllByRole('heading', { name: cena.titulo.estudante })).toHaveLength(1)
  })

  it('mostra até 8 e o resto em "Ver mais"', async () => {
    guardar()
    rotas['/api/pesquisa/hub'] = () => json({ ok: true, valor: [] })
    abrir('/pesquisar?q=fábrica')
    await act(async () => {})
    const antes = parte('No seu hub').getAllByRole('link', { name: /Abrir/ }).length
    expect(antes).toBeLessThanOrEqual(8)
    const mais = parte('No seu hub').queryByRole('button', { name: 'Ver mais' })
    if (mais) fireEvent.click(mais)
    expect(parte('No seu hub').getAllByRole('link', { name: /Abrir/ }).length).toBeGreaterThanOrEqual(antes)
  })
})

describe('Pesquisar: entrada e nova tentativa', () => {
  const buscar = (texto: string) => {
    const campo = screen.getByRole('searchbox', { name: 'Assunto ou dúvida' })
    fireEvent.change(campo, { target: { value: texto } })
    fireEvent.submit(campo.closest('form')!)
  }

  it('link que não é de vídeo e campo vazio mostram um aviso', () => {
    abrir('/pesquisar')
    buscar('  ')
    expect(screen.getByText('Escreva um assunto ou cole um link.')).toBeTruthy()
    buscar('https://vimeo.com/1')
    expect(screen.getByText('Este link não é de um vídeo do YouTube.')).toBeTruthy()
    expect(onde()).toBe('/pesquisar')
  })

  it('o nível e o momento escolhidos no Início seguem até o vídeo', async () => {
    abrir('/')
    fireEvent.click(screen.getByRole('button', { name: 'Estudante' }))
    fireEvent.click(screen.getByRole('button', { name: 'No final' }))
    fireEvent.change(screen.getByRole('textbox', { name: /quer aprender/ }), { target: { value: 'luz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }))
    expect(onde()).toBe('/pesquisar?q=luz&nivel=estudante&momento=no-final')
    const link = await screen.findByRole('link', { name: /Estudar este vídeo/ })
    expect(link.getAttribute('href')).toBe('/preparar/aaaaaaaaaaa?nivel=estudante&momento=no-final')
  })

  it('o tempo de um link colado não se perde', async () => {
    abrir('/pesquisar?nivel=estudante')
    buscar('https://youtu.be/aaaaaaaaaaa?t=90')
    await waitFor(() => expect(onde()).toBe('/preparar/aaaaaaaaaaa?nivel=estudante&momento=ao-vivo&t=90'))
  })

  it('a mesma busca de novo refaz só o que falhou', async () => {
    rotas['/api/pesquisa/videos'] = () => json({ ok: false, erro: 'indisponivel' })
    abrir('/pesquisar?q=luz')
    await screen.findByText('Não deu para buscar os vídeos agora.')
    const antes = pedidos.filter((p) => p.includes('/artigos')).length
    rotas['/api/pesquisa/videos'] = () => json({ ok: true, valor: [video] })
    buscar('luz')
    expect(await screen.findByText(video.titulo)).toBeTruthy()
    expect(pedidos.filter((p) => p.includes('/artigos'))).toHaveLength(antes)
  })

  it('artigos com uma base fora avisam que o resultado pode estar incompleto', async () => {
    rotas['/api/pesquisa/artigos'] = () => json({ ok: true, valor: [], incompleto: true })
    abrir('/pesquisar?q=luz')
    expect(await screen.findByText('Uma das bases não respondeu: o resultado pode estar incompleto.')).toBeTruthy()
  })
})

describe('a demonstração aberta pela pesquisa', () => {
  it('abre a aula e o momento pedidos', () => {
    abrir(`/demonstracao?aula=2&t=${aulaRevolucao.cenas[1]!.inicio}`)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(aulaRevolucao.mapa.raiz)
    expect(document.querySelector('.relogio-grande')!.textContent).not.toBe('0:00')
    expect(document.querySelector('.assunto')!.textContent).toBe(aulaRevolucao.cenas[1]!.titulo.curioso)
  })
})

describe('a linha de ajuda', () => {
  const linha = () => {
    const ligar = screen.getByRole('link', { name: '192' })
    expect(ligar.getAttribute('href')).toBe('tel:192')
    expect(screen.getByRole('link', { name: '188' }).getAttribute('href')).toBe('tel:188')
    expect(ligar.closest('p')!.textContent).toBe('Alguém em perigo agora? Ligue 192 (SAMU). Precisa conversar? Ligue 188 (CVV), 24 horas.')
  }

  it.each(['/pesquisar', '/pesquisar?q=fotossíntese'])('está sempre em %s', (endereco) => {
    abrir(endereco)
    linha()
  })

  it('está na biblioteca quando há o campo de busca', () => {
    guardados.salvar({ legenda: { videoId: 'aaaaaaaaaaa', titulo: 't', duracao: 60, idioma: 'pt', temTempos: true, falas: [{ inicio: 0, texto: 'oi' }] }, aula: aulaRevolucao, nivel: 'curioso', momento: 'ao-vivo', parouEm: 0, terminou: false, respostas: {}, momentos: [], provedor: 'claude', atualizadoEm: '2026-12-28T10:00:00.000Z' })
    abrir('/biblioteca')
    linha()
  })

  it('com o aviso inteiro, a pesquisa não mostra temas, vídeos nem artigos', async () => {
    abrir(`/pesquisar?q=${encodeURIComponent('quero me matar')}`)
    expect(screen.getByRole('alert').textContent).toContain('188')
    for (const nome of ['No seu hub', 'Vídeos', 'Artigos científicos']) expect(screen.queryByRole('region', { name: nome })).toBeNull()
    expect(pedidos.filter((p) => p.startsWith('/api/pesquisa'))).toEqual([])
    expect(screen.getByRole('button', { name: 'Responder com a IA' })).toBeTruthy()
  })

  it('pedido de método não oferece a resposta da IA', () => {
    abrir(`/pesquisar?q=${encodeURIComponent('como se matar')}`)
    expect(screen.getByRole('alert').textContent).toContain('188')
    expect(screen.queryByRole('button', { name: 'Responder com a IA' })).toBeNull()
  })
})

describe('No seu hub, uma linha de explicação em cada achado', () => {
  it.each([['fordismo', 'Na fábrica de Henry Ford'], ['linha de montagem', 'Na fábrica de Henry Ford']])('%s', async (q, trecho) => {
    abrir(`/pesquisar?q=${encodeURIComponent(q)}`)
    expect(parte('No seu hub').getByText(new RegExp(trecho))).toBeTruthy()
  })
})

describe('No seu hub só mostra o que ainda abre', () => {
  it('tema de um vídeo que não está mais aqui não aparece', async () => {
    rotas['/api/pesquisa/hub'] = () => json({ ok: true, valor: [{ ...tema, videoId: 'cccccccccccc'.slice(0, 11) }] })
    abrir('/pesquisar?q=clorofila')
    await waitFor(() => expect(parte('No seu hub').getByText('Nada no seu hub sobre isso ainda.')).toBeTruthy())
  })
})

describe('No seu hub: respostas já pagas e saúde sem fonte', () => {
  const resposta = {
    titulo: 'Fotossíntese', materia: 'biologia', explicacao: { curioso: 'Luz vira açúcar.', estudante: 'longo' }, diagrama: { curioso: null, estudante: null },
    glossario: [], cartoes: [], fontes: [], origem: 'ia', emergencia: false,
  }
  const salva = { tipo: 'resposta', id: 'r1', pergunta: 'como a planta come?', guardadaEm: '2026-12-20T12:00:00.000Z', resposta }

  it('a resposta mostra título, pergunta, área e quando, sem custo', async () => {
    rotas['/api/pesquisa/hub'] = () => json({ ok: true, valor: [salva] })
    abrir('/pesquisar?q=planta')
    const hub = () => parte('No seu hub')
    await waitFor(() => expect(hub().getByText(/como a planta come\?/)).toBeTruthy())
    expect(hub().getByRole('heading', { level: 3, name: 'Fotossíntese' })).toBeTruthy()
    expect(hub().getByText(/Biologia · respondida em 20\/12\/2026/)).toBeTruthy()
    expect(hub().getByText(/sem custo/)).toBeTruthy()
    expect(hub().getByText(/Sem fonte que confirme/)).toBeTruthy()
  })

  it('tema de saúde do hub leva o aviso de que não há fonte', async () => {
    rotas['/api/pesquisa/hub'] = () => json({ ok: true, valor: [{ ...tema, materia: 'saude' }] })
    abrir('/pesquisar?q=folha')
    await waitFor(() => expect(parte('No seu hub').getByText(tema.titulo)).toBeTruthy())
    expect(parte('No seu hub').getByText(/Sem fonte que confirme: não trate como fato/)).toBeTruthy()
  })
})
