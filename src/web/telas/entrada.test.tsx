// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../../shared/exemplos'
import type { Conexao, Legenda } from '../../shared/tipos'
import { App } from '../App'
import { comCalma } from '../cliqueCalmo'
import { aulaEmMemoria, esquecerDaAba, guardarOuManter } from '../aulasDaAba'
import { guardados, type Guardado } from '../guardados'
import { memoria } from '../memoria'
import { esquecerOrigem, navegar } from '../rota'
import { cancelar, esquecerTranscricoes } from '../preparo'

const ID = 'aircAruvnKk'
const URL_VIDEO = `https://youtu.be/${ID}`
const legenda: Legenda = {
  videoId: ID,
  titulo: 'Parada no pronto-socorro',
  duracao: 522,
  idioma: 'pt',
  temTempos: true,
  falas: [{ inicio: 48, texto: 'oi' }],
}
const ativa: Conexao[] = [{ provedor: 'claude', modo: 'chave', final: 'AAAA', ativa: true }]
const pronta = { aula: aulaParada, uso: { entrada: 1, saida: 1 }, custo: 0.1234 }

type Pedido = { caminho: string; corpo: any; sinal?: AbortSignal }
let pedidos: Pedido[]
let rotas: Record<string, (p: Pedido) => unknown>

const json = (dados: unknown) => new Response(JSON.stringify(dados), { headers: { 'content-type': 'application/json' } })

/** Uma resposta de `/api/aula` que o teste alimenta linha a linha. */
function fluxo(sinal?: AbortSignal) {
  let controle!: ReadableStreamDefaultController<Uint8Array>
  const corpo = new ReadableStream<Uint8Array>({ start: (c) => void (controle = c) })
  sinal?.addEventListener('abort', () => controle.error(new DOMException('cancelado', 'AbortError')))
  const enviar = (linha: object) => act(async () => void controle.enqueue(new TextEncoder().encode(`${JSON.stringify(linha)}\n`)))
  return { resposta: new Response(corpo), enviar }
}
const linhas = (...l: object[]) => new Response(l.map((x) => JSON.stringify(x)).join('\n') + '\n')

/** Fora as conferências que não leem o vídeo nem gastam: a conexão em uso e se a aula já está guardada. */
const semConexoes = () => pedidos.filter((p) => p.caminho !== '/api/conexoes' && p.caminho !== '/api/aula/guardada')

beforeEach(() => {
  localStorage.clear()
  pedidos = []
  rotas = {
    '/api/conexoes': () => json(ativa),
    '/api/video': () => json({ ok: true, valor: { videoId: ID, titulo: legenda.titulo } }),
    '/api/legenda': () => json({ ok: true, valor: legenda }),
    '/api/aula': () => linhas({ etapa: 'assuntos' }, { etapa: 'diagramas' }, pronta),
  }
  vi.stubGlobal('fetch', async (caminho: string, opcoes: RequestInit = {}) => {
    const pedido = { caminho, corpo: opcoes.body ? JSON.parse(String(opcoes.body)) : undefined, sinal: opcoes.signal ?? undefined }
    pedidos.push(pedido)
    return rotas[caminho]!(pedido)
  })
})
afterEach(() => {
  cleanup()
  cancelar()
  esquecerTranscricoes()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function abrir(endereco = '/') {
  window.history.replaceState(null, '', endereco)
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
const chamadas = (caminho: string) => pedidos.filter((p) => p.caminho === caminho)
const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome })
const clicar = (nome: string | RegExp) => comCalma(() => fireEvent.click(botao(nome)))
function colar(texto: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /quer aprender/ }), { target: { value: texto } })
  clicar('Começar')
}
const onde = () => window.location.pathname + window.location.search
const registro = (mudancas: Partial<Guardado> = {}): Guardado => ({
  legenda,
  aula: aulaParada,
  nivel: 'curioso',
  momento: 'ao-vivo',
  parouEm: 141,
  terminou: false,
  respostas: {},
  momentos: [],
  provedor: 'claude',
  atualizadoEm: '2026-12-28T10:00:00.000Z',
  ...mudancas,
})

describe('Início', () => {
  it('link que não é do YouTube mostra o texto do design, sem chamar o servidor', () => {
    abrir()
    colar('www.meusvideos.com/aula-12')
    expect(screen.getByText('Este link não é de um vídeo do YouTube.')).toBeTruthy()
    expect(semConexoes()).toEqual([])
  })

  it('vídeo bloqueado volta ao início com o texto do design, sem gerar', async () => {
    rotas['/api/legenda'] = () => json({ ok: false, erro: 'video-bloqueado' })
    abrir()
    colar(URL_VIDEO)
    expect(await screen.findByText('Este vídeo só pode ser visto no próprio YouTube.')).toBeTruthy()
    expect(window.location.pathname).toBe('/')
    expect(chamadas('/api/aula')).toEqual([])
  })

  it('sem vídeos, avisa e mostra a aula pronta como exemplo; tem o caminho da demonstração', () => {
    abrir()
    expect(screen.getByRole('heading', { level: 2, name: 'Comece por um exemplo' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Ver todos/ })).toBeNull()
    expect(screen.getByRole('link', { name: /Ver o exemplo: Revolução industrial/ }).getAttribute('href')).toBe('/assistir/neP2J172XDs')
    expect(screen.getByRole('link', { name: 'Ver uma demonstração' }).getAttribute('href')).toBe('/demonstracao')
    expect(screen.getByText('Conteúdo educativo, preparado com IA. Confira as fontes.')).toBeTruthy()
  })

  it('só o essencial: sem descrições, exemplos nem aviso de custo; as duas escolhas têm nome', () => {
    abrir()
    const grupo = (name: string) => within(screen.getByRole('group', { name })).getAllByRole('button').map((b) => b.textContent)
    expect(grupo('Seu nível')).toEqual(['Curioso', 'Estudante'])
    expect(grupo('Quando aprender')).toEqual(['Ao vivo', 'No final'])
    for (const sobra of [/Por exemplo/, /Explicações curtas/, /acompanham o vídeo/, /conta de IA/]) expect(screen.queryByText(sobra)).toBeNull()
  })

  it('com e sem vídeos, diz o que o hub faz e como funciona; os números de ajuda ficam nas outras telas', () => {
    for (const comVideo of [false, true]) {
      if (comVideo) guardados.salvar(registro())
      abrir()
      expect(screen.getByText(/O hub transforma vídeos do YouTube em aulas/)).toBeTruthy()
      const faixa = within(screen.getByRole('region', { name: 'Como funciona' }))
      expect(faixa.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Escolha', 'Assista', 'Revise'])
      expect(faixa.queryAllByRole('link')).toEqual([])
      expect(screen.queryByRole('link', { name: /^(192|188)$/ })).toBeNull()
      cleanup()
    }
  })

  // "Começar" com um link já prepara a aula, sem passar por outro aviso: aqui é a última chance de dizer.
  it('com um link de vídeo novo no campo, avisa do custo antes de começar', () => {
    guardados.salvar(registro())
    abrir()
    const campo = screen.getByRole('textbox', { name: /quer aprender/ })
    const escrever = (value: string) => fireEvent.change(campo, { target: { value } })
    escrever('fotossíntese')
    expect(screen.queryByText(/usa a sua conta de IA/)).toBeNull()
    escrever('https://youtu.be/bbbbbbbbbbb')
    expect(screen.getByText(/usa a sua conta de IA/)).toBeTruthy()
    // O já estudado abre direto e não custa.
    escrever(URL_VIDEO)
    expect(screen.queryByText(/usa a sua conta de IA/)).toBeNull()
  })

  it.each(['sem-aula', 'limite', 'servidor'])('vindo com erro=%s e o link no campo, mostra o erro e o custo juntos', async (erro) => {
    abrir(`/?erro=${erro}&link=${encodeURIComponent(URL_VIDEO)}`)
    expect(document.querySelector('.erro-do-campo')).toBeTruthy()
    expect(screen.getByText(/usa a sua conta de IA/)).toBeTruthy()
    // A conferência falhou (o teste não a responde): na dúvida, o aviso continua.
    await act(async () => {})
    expect(screen.getByText(/usa a sua conta de IA/)).toBeTruthy()
  })

  it('uma falha ao começar não esconde o custo', async () => {
    rotas['/api/conexoes'] = () => Promise.reject(new TypeError('fetch failed'))
    abrir()
    colar(URL_VIDEO)
    expect(await screen.findByText(/falar com o servidor do hub/)).toBeTruthy()
    expect(screen.getByText(/usa a sua conta de IA/)).toBeTruthy()
  })

  it.each([
    ['guardada', false],
    ['andando', false],
    ['nova', true],
  ])('aula %s no servidor: avisa do custo? %s; pergunta uma vez por vídeo, não por tecla', async (estado, avisa) => {
    rotas['/api/aula/guardada'] = () => json({ estado })
    abrir()
    const campo = screen.getByRole('textbox', { name: /quer aprender/ })
    const escrever = (value: string) => fireEvent.change(campo, { target: { value } })
    for (const parte of ['https', 'https://youtu.be/', 'https://youtu.be/airc']) escrever(parte)
    await act(async () => {})
    expect(chamadas('/api/aula/guardada')).toEqual([])
    escrever(URL_VIDEO)
    // Enquanto não se sabe, avisa.
    expect(screen.getByText(/usa a sua conta de IA/)).toBeTruthy()
    escrever(`${URL_VIDEO}?t=9`)
    escrever(`${URL_VIDEO}?t=90`)
    await act(async () => {})
    expect(screen.queryByText(/usa a sua conta de IA/) !== null).toBe(avisa)
    // O StrictMode dos testes monta duas vezes, mas não repete efeitos que chegam depois.
    expect(chamadas('/api/aula/guardada')).toHaveLength(1)
  })

  describe('a resposta "de graça" envelhece com o Início aberto', () => {
    const custo = () => screen.queryByText(/usa a sua conta de IA/)
    const responder = (estado: string) => void (rotas['/api/aula/guardada'] = () => json({ estado }))
    /** Uma aula em preparo, a pessoa de volta ao Início e o mesmo link no campo. */
    async function preparandoEmSegundoPlano() {
      let f!: ReturnType<typeof fluxo>
      rotas['/api/aula'] = (p) => (f = fluxo(p.sinal)).resposta
      responder('andando')
      abrir()
      colar(URL_VIDEO)
      await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
      await act(async () => {
        window.history.replaceState(null, '', '/')
        window.dispatchEvent(new PopStateEvent('popstate'))
      })
      fireEvent.change(screen.getByRole('textbox', { name: /quer aprender/ }), { target: { value: URL_VIDEO } })
      await waitFor(() => expect(custo()).toBeNull())
      return f
    }

    it('cancelar a preparação no aviso traz o custo de volta', async () => {
      await preparandoEmSegundoPlano()
      responder('nova')
      clicar('Cancelar a preparação')
      // Na mesma hora, antes de o servidor responder.
      expect(custo()).toBeTruthy()
      await act(async () => {})
      expect(custo()).toBeTruthy()
    })

    it('a preparação que falha longe da tela traz o custo de volta', async () => {
      const f = await preparandoEmSegundoPlano()
      responder('nova')
      await f.enviar({ erro: 'indisponivel' })
      expect(await screen.findByText('A preparação da aula não deu certo.')).toBeTruthy()
      expect(custo()).toBeTruthy()
    })

    it('voltar à janela confere de novo: outra aba pode ter mudado', async () => {
      responder('guardada')
      abrir(`/?link=${encodeURIComponent(URL_VIDEO)}`)
      await waitFor(() => expect(custo()).toBeNull())
      responder('nova')
      await act(async () => void window.dispatchEvent(new Event('focus')))
      expect(custo()).toBeTruthy()
    })

    it('mudou sem ninguém avisar: Começar confere, mostra o custo e só gasta no segundo clique', async () => {
      responder('guardada')
      abrir(`/?link=${encodeURIComponent(URL_VIDEO)}`)
      await waitFor(() => expect(custo()).toBeNull())
      responder('nova')
      await act(async () => clicar('Começar'))
      expect(custo()).toBeTruthy()
      expect(screen.getByText(/deixou de ser de graça/)).toBeTruthy()
      expect(onde()).not.toContain('/preparar')
      expect(chamadas('/api/aula')).toEqual([])
      await act(async () => clicar('Começar'))
      await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
    })

    it.each([
      ['fora do ar', () => Promise.reject(new TypeError('fetch failed'))],
      ['com defeito', () => json({ erro: 'falha' })],
    ])('servidor %s na conferência: diz isso, e não que a aula passou a custar; nada é pedido', async (_, resposta) => {
      responder('guardada')
      abrir(`/?link=${encodeURIComponent(URL_VIDEO)}`)
      await waitFor(() => expect(custo()).toBeNull())
      rotas['/api/aula/guardada'] = resposta
      await act(async () => clicar('Começar'))
      expect(screen.getByText(/falar com o servidor do hub/)).toBeTruthy()
      expect(screen.queryByText(/deixou de ser de graça/)).toBeNull()
      // Sem saber, o custo volta a aparecer.
      expect(custo()).toBeTruthy()
      expect(botao('Começar').hasAttribute('disabled')).toBe(false)
      expect(chamadas('/api/aula')).toEqual([])
    })

    it('servidor que não responde: em 5 s, Começar volta e diz o que houve, sem pedir nada', async () => {
      responder('guardada')
      abrir(`/?link=${encodeURIComponent(URL_VIDEO)}`)
      await waitFor(() => expect(custo()).toBeNull())
      vi.useFakeTimers()
      try {
        rotas['/api/aula/guardada'] = () => new Promise(() => {})
        clicar('Começar')
        await act(async () => void (await vi.advanceTimersByTimeAsync(4900)))
        expect(botao('Começar').hasAttribute('disabled')).toBe(true)
        await act(async () => void (await vi.advanceTimersByTimeAsync(200)))
        expect(botao('Começar').hasAttribute('disabled')).toBe(false)
        expect(screen.getByText('O hub demorou a responder. Tente de novo.')).toBeTruthy()
        expect(chamadas('/api/aula')).toEqual([])
      } finally {
        vi.useRealTimers()
      }
    })

    it.each([
      ['de um vídeo novo', 'nova'],
      ['de uma aula de graça', 'guardada'],
    ])('conexões que não respondem no Começar %s: em 5 s o botão volta, e a resposta tardia não começa nada', async (_, estado) => {
      responder(estado)
      abrir(`/?link=${encodeURIComponent(URL_VIDEO)}`)
      await act(async () => {})
      vi.useFakeTimers()
      try {
        let soltar!: (r: Response) => void
        rotas['/api/conexoes'] = () => new Promise<Response>((r) => (soltar = r))
        await act(async () => clicar('Começar'))
        await act(async () => void (await vi.advanceTimersByTimeAsync(5100)))
        expect(botao('Começar').hasAttribute('disabled')).toBe(false)
        expect(screen.getByText('O hub demorou a responder. Tente de novo.')).toBeTruthy()
        await act(async () => soltar(json(ativa)))
        await act(async () => void (await vi.advanceTimersByTimeAsync(1000)))
        expect(window.location.pathname).toBe('/')
        expect(chamadas('/api/aula')).toEqual([])
      } finally {
        vi.useRealTimers()
      }
    })

    it('aula apagada em outra aba também não é cobrada sem aviso', async () => {
      guardados.salvar(registro())
      abrir(`/?link=${encodeURIComponent(URL_VIDEO)}`)
      expect(custo()).toBeNull()
      localStorage.clear()
      responder('nova')
      await act(async () => clicar('Começar'))
      expect(custo()).toBeTruthy()
      expect(chamadas('/api/aula')).toEqual([])
    })

    it('sair do Início durante a conferência não começa nada', async () => {
      responder('guardada')
      abrir(`/?link=${encodeURIComponent(URL_VIDEO)}`)
      await waitFor(() => expect(custo()).toBeNull())
      let soltar!: (r: Response) => void
      rotas['/api/aula/guardada'] = () => new Promise<Response>((r) => (soltar = r))
      clicar('Começar')
      await act(async () => navegar('/biblioteca'))
      await act(async () => soltar(json({ estado: 'guardada' })))
      expect(window.location.pathname).toBe('/biblioteca')
      expect(chamadas('/api/aula')).toEqual([])
    })
  })

  it('aula só na memória da aba não custa: não avisa', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError')
    })
    guardarOuManter(registro())
    expect(aulaEmMemoria(ID)).toBeTruthy()
    abrir(`/?link=${encodeURIComponent(URL_VIDEO)}`)
    expect(screen.queryByText(/usa a sua conta de IA/)).toBeNull()
    esquecerDaAba(ID)
  })

  it('o cartão é um link só, com o ponto em que parou, e não remove', () => {
    guardados.salvar(registro())
    guardados.salvar(registro({ legenda: { ...legenda, videoId: 'bbbbbbbbbbb', titulo: 'Outro' }, terminou: true, parouEm: 522 }))
    abrir()
    const cartoes = within(screen.getByRole('region', { name: 'Continuar' })).getAllByRole('listitem')
    expect(cartoes.map((c) => within(c).getAllByRole('link').length)).toEqual([1, 1])
    expect(screen.getByRole('link', { name: `Retomar ${legenda.titulo}, parou em 2:21 de 8:42` }).getAttribute('href')).toBe(`/assistir/${ID}`)
    expect(screen.getByRole('link', { name: 'Revisar Outro, assistido até o fim' }).getAttribute('href')).toBe('/revisao/bbbbbbbbbbb')
    expect(screen.queryByRole('button', { name: /Remover/ })).toBeNull()
  })

  it('vídeo já estudado abre direto, com as escolhas, sem chamar a IA', async () => {
    guardados.salvar(registro())
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Estudante' }))
    fireEvent.click(screen.getByRole('button', { name: 'No final' }))
    colar(`  ${URL_VIDEO}?t=90  `)
    await waitFor(() => expect(onde()).toBe(`/assistir/${ID}?t=90`))
    expect(guardados.ler(ID)).toMatchObject({ nivel: 'estudante', momento: 'no-final' })
    expect(semConexoes()).toEqual([])
  })

  it('sem IA conectada, leva a Conectar IA guardando o vídeo e as escolhas', async () => {
    rotas['/api/conexoes'] = () => json([])
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Estudante' }))
    colar(`youtube.com/shorts/${ID}`)
    await waitFor(() => expect(window.location.pathname).toBe('/conectar'))
    expect(new URLSearchParams(window.location.search).get('voltar')).toBe(`/preparar/${ID}?nivel=estudante&momento=ao-vivo`)
    expect(chamadas('/api/legenda')).toEqual([])
  })

  it.each([
    ['rede caída', () => Promise.reject(new TypeError('fetch failed'))],
    ['proxy sem servidor', () => new Response('', { status: 502 })],
  ])('servidor do hub fora do ar (%s): mensagem clara', async (_, resposta) => {
    rotas['/api/conexoes'] = resposta
    abrir()
    colar(URL_VIDEO)
    expect(await screen.findByText(/falar com o servidor do hub/)).toBeTruthy()
    expect(window.location.pathname).toBe('/')
  })

  it('o título da página e o foco acompanham a navegação, e Voltar funciona', async () => {
    abrir()
    expect(document.title).toBe('Hub de ensino')
    expect(document.activeElement).toBe(document.body)
    fireEvent.click(screen.getByRole('link', { name: 'Ver uma demonstração' }))
    await waitFor(() => expect(document.title).toBe('Demonstração · Hub de ensino'))
    expect(document.activeElement?.tagName).toBe('H1')
    act(() => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.getByRole('textbox', { name: /quer aprender/ })).toBeTruthy()
    expect(document.title).toBe('Hub de ensino')
  })
})

describe('Preparação', () => {
  it('etapas reais, uma geração só, assunto identificado, custo e aula guardada', async () => {
    const f = fluxo()
    rotas['/api/aula'] = () => f.resposta
    abrir()
    colar(URL_VIDEO)
    expect(await screen.findByRole('heading', { name: /Preparando/ })).toBeTruthy()
    const atual = () => document.querySelector('[aria-current="step"]')?.textContent
    await waitFor(() => expect(atual()).toContain('Buscando artigos'))
    await f.enviar({ etapa: 'diagramas' })
    await waitFor(() => expect(atual()).toContain('Montando os diagramas'))
    expect(screen.getByText(/Tempo: 0:0\d/)).toBeTruthy()
    await f.enviar(pronta)
    expect(await screen.findByText('Assunto identificado: Saúde')).toBeTruthy()
    expect(screen.getByText('Custo estimado desta aula: US$ 0,12')).toBeTruthy()
    expect(chamadas('/api/aula')).toHaveLength(1)
    expect(chamadas('/api/legenda')).toHaveLength(1)
    expect(chamadas('/api/aula')[0]!.corpo).toEqual({ legenda, pedido: expect.any(String) })
    expect(guardados.ler(ID)).toMatchObject({ nivel: 'curioso', momento: 'ao-vivo', parouEm: 0, provedor: 'claude' })
    clicar('Assistir agora')
    expect(onde()).toBe(`/assistir/${ID}`)
  })

  it('abrir ou recarregar o endereço não gera nada sozinho', async () => {
    abrir(`/preparar/${ID}?nivel=estudante&momento=no-final`)
    expect(botao('Preparar a aula')).toBeTruthy()
    expect(screen.getByText(/usa a sua conta de IA/)).toBeTruthy()
    // Qual vídeo é: só a capa e o título, que não custam nada.
    expect(await screen.findByRole('heading', { name: legenda.titulo })).toBeTruthy()
    expect(document.querySelector('img')!.getAttribute('src')).toContain(`/vi/${ID}/`)
    expect(screen.getByText('Estudante · No final')).toBeTruthy()
    expect(new Set(semConexoes().map((p) => p.caminho))).toEqual(new Set(['/api/video']))
    clicar('Preparar a aula')
    expect(await screen.findByText('Assunto identificado: Saúde')).toBeTruthy()
    expect(guardados.ler(ID)).toMatchObject({ nivel: 'estudante', momento: 'no-final' })
  })

  it.each([
    ['Cancelar', () => clicar('Cancelar')],
    [
      'sair da página, confirmando',
      async () => {
        fireEvent.click(screen.getByRole('link', { name: 'Trocar de vídeo' }))
        fireEvent.click(await screen.findByRole('button', { name: 'Sair e cancelar' }))
      },
    ],
  ])('%s interrompe o pedido', async (_, sair) => {
    rotas['/api/aula'] = (p) => fluxo(p.sinal).resposta
    abrir()
    colar(URL_VIDEO)
    await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
    await act(async () => void (await sair()))
    await waitFor(() => expect(window.location.pathname).toBe('/'))
    expect(chamadas('/api/aula')[0]!.sinal!.aborted).toBe(true)
    // O servidor só para com o "Cancelar", e é este pedido que ele para.
    expect(chamadas('/api/aula/cancelar')[0]!.corpo).toEqual({ pedido: chamadas('/api/aula')[0]!.corpo.pedido })
  })

  it('gerando, fechar ou recarregar pede confirmação; pronta, não pede mais', async () => {
    const f = fluxo()
    rotas['/api/aula'] = () => f.resposta
    abrir()
    const sair = () => {
      const e = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(e)
      return e.defaultPrevented
    }
    expect(sair()).toBe(false)
    colar(URL_VIDEO)
    await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
    expect(sair()).toBe(true)
    await f.enviar(pronta)
    expect(sair()).toBe(false)
    expect(chamadas('/api/aula/cancelar')).toEqual([])
  })

  it('aula recuperada de graça diz que já estava guardada, sem "US$ 0,00"', async () => {
    rotas['/api/aula'] = () => linhas({ ...pronta, custo: 0, guardada: true })
    abrir()
    colar(URL_VIDEO)
    expect(await screen.findByText('Esta aula já estava guardada no hub: sem custo.')).toBeTruthy()
    expect(screen.queryByText(/US\$/)).toBeNull()
  })

  it.each([
    ['guardada', 'Esta aula já está guardada no hub: preparar não custa nada.'],
    ['andando', 'Esta aula ainda está sendo preparada: o botão acompanha a mesma, sem pagar de novo.'],
  ])('antes do clique, a aula %s não diz que é cobrada', async (estado, texto) => {
    rotas['/api/aula/guardada'] = () => json({ estado })
    abrir(`/preparar/${ID}`)
    expect(await screen.findByText(texto)).toBeTruthy()
    expect(screen.queryByText(/cobrad/)).toBeNull()
    expect(chamadas('/api/aula/guardada')[0]!.corpo).toEqual({ videoId: ID })
    expect(chamadas('/api/aula')).toEqual([])
  })

  it('sem legenda, aceita a transcrição; sem tempos, avisa antes de gerar', async () => {
    rotas['/api/legenda'] = () => json({ ok: false, erro: 'sem-legenda' })
    rotas['/api/transcricao'] = () => json({ ok: true, valor: { ...legenda, temTempos: false, duracao: null, falas: [{ inicio: null, texto: 'oi' }] } })
    abrir()
    colar(URL_VIDEO)
    const campo = await screen.findByRole('textbox', { name: 'Transcrição do vídeo' })
    fireEvent.change(campo, { target: { value: 'oi' } })
    clicar('Usar a transcrição')
    expect(await screen.findByText('Sem os tempos, o material aparece só na revisão.')).toBeTruthy()
    expect(chamadas('/api/transcricao')[0]!.corpo).toEqual({ url: `https://www.youtube.com/watch?v=${ID}`, texto: 'oi' })
    expect(chamadas('/api/aula')).toEqual([])
    clicar('Preparar mesmo assim')
    expect(await screen.findByText('Assunto identificado: Saúde')).toBeTruthy()
  })

  it('vídeo com mais de 60 minutos avisa e espera a confirmação', async () => {
    rotas['/api/legenda'] = () => json({ ok: true, valor: { ...legenda, duracao: 3700 } })
    abrir()
    colar(URL_VIDEO)
    expect(await screen.findByText(/demorar mais e custar mais/)).toBeTruthy()
    expect(chamadas('/api/aula')).toEqual([])
    clicar('Preparar mesmo assim')
    await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
  })

  it.each([
    ['sem-acesso', /confira a chave ou o login/],
    ['sem-credito', /sem crédito/],
    ['limite', /limitou os pedidos/],
    ['recusada', /não quis preparar/],
    ['indisponivel', /A IA não respondeu/],
    ['resposta-invalida', /não deu para usar/],
  ])('falha "%s": mensagem própria e tentar de novo sem reler a legenda', async (erro, mensagem) => {
    rotas['/api/aula'] = () => linhas({ etapa: 'assuntos' }, { erro })
    abrir()
    colar(URL_VIDEO)
    expect((await screen.findByRole('alert')).textContent).toMatch(mensagem)
    rotas['/api/aula'] = () => linhas(pronta)
    clicar('Tentar de novo')
    expect(await screen.findByText('Assunto identificado: Saúde')).toBeTruthy()
    expect(chamadas('/api/legenda')).toHaveLength(1)
    expect(chamadas('/api/aula')).toHaveLength(2)
  })

  it('mostra a busca de artigos como etapa, e avisa sem abrir sozinha quando não veio nenhum', async () => {
    const f = fluxo()
    rotas['/api/aula'] = () => f.resposta
    abrir()
    colar(URL_VIDEO)
    const atual = () => document.querySelector('[aria-current="step"]')?.textContent
    await waitFor(() => expect(atual()).toContain('Buscando artigos'))
    await f.enviar({ etapa: 'artigos' })
    await f.enviar({ etapa: 'assuntos' })
    expect(atual()).toContain('Encontrando os assuntos')
    await f.enviar({ ...pronta, semArtigos: true })
    expect(await screen.findByText(/preparada sem eles/)).toBeTruthy()
    expect(screen.queryByText('O vídeo abre sozinho quando tudo estiver pronto.')).toBeNull()
  })

  it('resposta que acaba no meio vira aviso sobre o servidor', async () => {
    rotas['/api/aula'] = () => linhas({ etapa: 'assuntos' })
    abrir()
    colar(URL_VIDEO)
    expect((await screen.findByRole('alert')).textContent).toMatch(/servidor do hub/)
  })

  it('aula sem cenas avisa e permite assistir', async () => {
    rotas['/api/aula'] = () => linhas({ ...pronta, aula: { ...aulaParada, cenas: [], mapa: { raiz: '', ramos: [] } } })
    abrir()
    colar(URL_VIDEO)
    expect(await screen.findByText('Não encontramos um assunto para ensinar neste vídeo.')).toBeTruthy()
    clicar('Assistir ao vídeo')
    expect(onde()).toBe(`/assistir/${ID}`)
  })

  it('sem espaço no navegador, a aula ainda abre nesta aba', async () => {
    vi.spyOn(guardados, 'salvar').mockReturnValue(false)
    abrir()
    colar(URL_VIDEO)
    expect(await screen.findByText(/Não deu para guardar/)).toBeTruthy()
    clicar('Assistir agora')
    expect(screen.getByRole('heading', { level: 1, name: legenda.titulo })).toBeTruthy()
  })
})

// Um vídeo que os testes acima não deixaram guardado em memória.
const OUTRO = 'ccccccccccc'
const OUTRO_URL = `https://youtu.be/${OUTRO}`
const outra: Legenda = { ...legenda, videoId: OUTRO }

describe('cuidados da entrada', () => {
  const semLegenda = () => json({ ok: false, erro: 'sem-legenda' })
  const transcricao = () => json({ ok: true, valor: outra })
  async function colarTranscricao() {
    fireEvent.change(await screen.findByRole('textbox', { name: 'Transcrição do vídeo' }), { target: { value: '0:48 oi' } })
    clicar('Usar a transcrição')
  }

  it('enquanto a transcrição vai, não dá para ler de novo', async () => {
    rotas['/api/legenda'] = semLegenda
    rotas['/api/transcricao'] = () => new Promise(() => {})
    abrir()
    colar(OUTRO_URL)
    await colarTranscricao()
    expect((botao('Tentar ler de novo') as HTMLButtonElement).disabled).toBe(true)
    expect((botao('Usar a transcrição') as HTMLButtonElement).disabled).toBe(true)
  })

  it('a transcrição colada vale ao voltar de Conectar IA', async () => {
    // Cada teste usa a sua: a aula desta fica em memória.
    rotas['/api/legenda'] = semLegenda
    rotas['/api/transcricao'] = transcricao
    rotas['/api/aula'] = () => linhas({ erro: 'sem-acesso', uso: { entrada: 0, saida: 0 }, custo: 0 })
    abrir()
    colar(OUTRO_URL)
    await colarTranscricao()
    fireEvent.click(await screen.findByRole('link', { name: 'Conectar IA' }))
    rotas['/api/aula'] = () => linhas(pronta)
    fireEvent.click(await screen.findByRole('button', { name: 'Preparar o vídeo escolhido' }))
    expect(await screen.findByRole('heading', { name: /Aula/ })).toBeTruthy()
    expect(chamadas('/api/legenda')).toHaveLength(1)
    expect(chamadas('/api/aula')[1]!.corpo.legenda).toEqual(outra)
  })

  it('resposta atrasada de "Começar" não puxa de volta nem gera', async () => {
    let responder!: (r: Response) => void
    rotas['/api/conexoes'] = () => new Promise<Response>((r) => (responder = r))
    abrir()
    colar(OUTRO_URL)
    fireEvent.click(screen.getByRole('link', { name: 'Ver uma demonstração' }))
    await act(async () => responder(json(ativa)))
    expect(window.location.pathname).toBe('/demonstracao')
    expect(chamadas('/api/legenda')).toEqual([])
  })

  it('o botão "Preparar a aula" fica ocupado enquanto confere a conexão', async () => {
    rotas['/api/conexoes'] = () => new Promise(() => {})
    abrir(`/preparar/${OUTRO}`)
    clicar('Preparar a aula')
    expect((botao('Preparar a aula') as HTMLButtonElement).disabled).toBe(true)
  })

  it.each([
    ['legenda-longa', /grande demais/],
    ['uma-recusa-nova', /Não deu para ler este vídeo/],
  ])('recusa %s aparece no Início', async (erro, texto) => {
    rotas['/api/legenda'] = () => json({ ok: false, erro })
    abrir()
    colar(OUTRO_URL)
    expect(await screen.findByText(texto)).toBeTruthy()
  })

  it('aula guardada ilegível: avisa no Início e antes de cobrar de novo', async () => {
    rotas['/api/legenda'] = () => json({ ok: true, valor: outra })
    localStorage.setItem(`hub:v1:${OUTRO}`, '{"quebrado"')
    abrir()
    expect(screen.getByText(/1 aula guardada neste navegador não pôde ser lida/)).toBeTruthy()
    colar(OUTRO_URL)
    expect(await screen.findByText(/aula guardada deste vídeo que não conseguimos ler/)).toBeTruthy()
    expect(chamadas('/api/aula')).toEqual([])
    clicar('Preparar mesmo assim')
    await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
  })
})

describe('transcrição colada e desistência', () => {
  const OUTRO = 'ddddddddddd'
  async function atePedirAIA() {
    rotas['/api/legenda'] = () => json({ ok: false, erro: 'sem-legenda' })
    rotas['/api/transcricao'] = () => json({ ok: true, valor: { ...legenda, videoId: OUTRO } })
    rotas['/api/aula'] = () => linhas({ erro: 'sem-acesso' })
    abrir()
    colar(`https://youtu.be/${OUTRO}`)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Transcrição do vídeo' }), { target: { value: '0:48 oi' } })
    clicar('Usar a transcrição')
    await screen.findByRole('link', { name: 'Conectar IA' })
  }

  it.each([
    ['Cancelar', () => clicar('Cancelar')],
    ['Trocar de vídeo', () => fireEvent.click(screen.getByRole('link', { name: 'Trocar de vídeo' }))],
  ])('%s esquece a transcrição', async (_, desistir) => {
    await atePedirAIA()
    desistir()
    colar(`https://youtu.be/${OUTRO}`)
    expect(await screen.findByRole('textbox', { name: 'Transcrição do vídeo' })).toBeTruthy()
    expect(chamadas('/api/aula')).toHaveLength(1)
  })

  it('sair de Conectar IA para o início também esquece', async () => {
    await atePedirAIA()
    fireEvent.click(screen.getByRole('link', { name: 'Conectar IA' }))
    fireEvent.click(await screen.findByRole('link', { name: 'Voltar ao início' }))
    colar(`https://youtu.be/${OUTRO}`)
    expect(await screen.findByRole('textbox', { name: 'Transcrição do vídeo' })).toBeTruthy()
    expect(chamadas('/api/aula')).toHaveLength(1)
  })
})

describe('refazer a aula: ida, volta e sair', () => {
  const ID5 = 'ddddddddddd'
  const legenda5: Legenda = { ...legenda, videoId: ID5 }
  const guardar = (mudancas: Partial<Guardado> = {}) => guardados.salvar(registro({ legenda: legenda5, ...mudancas }))
  const preparado = () => `/preparar/${ID5}?refazer=1`
  const cartao = (cartaoId: string) => ({ videoId: ID5, cartaoId, passo: 2, venceEm: '2027-01-01' })
  const irPara = (endereco: string) =>
    act(() => {
      navegar(endereco)
    })

  beforeEach(() => esquecerDaAba(ID5))

  it('passar por Conectar IA volta à confirmação, sem perder o nível e o momento', async () => {
    guardar({ nivel: 'estudante', momento: 'no-final' })
    let contas: Conexao[] = []
    rotas['/api/conexoes'] = () => json(contas)
    rotas['/api/conexoes/youtube'] = () => json({ final: null })
    rotas['/api/conexoes/chave'] = () => json({ ok: true, valor: (contas = ativa) })
    abrir(preparado())
    clicar('Refazer a aula')
    await waitFor(() => expect(window.location.pathname).toBe('/conectar'))
    const campoDaChave = screen.getAllByLabelText<HTMLInputElement>('Chave')[0]!
    fireEvent.change(campoDaChave, { target: { value: 'sk-ant-api03-xxxxxxxxxxxxxxxxxxxx' } })
    fireEvent.submit(campoDaChave.closest('form')!)
    fireEvent.click(await screen.findByRole('button', { name: 'Voltar para refazer a aula' }))
    expect(onde()).toBe(preparado())
    expect(guardados.ler(ID5)).toEqual(registro({ legenda: legenda5, nivel: 'estudante', momento: 'no-final' }))
    expect(chamadas('/api/aula')).toHaveLength(0)
    clicar('Refazer a aula')
    await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
    expect(chamadas('/api/aula')[0]!.corpo.refazer).toBe(true)
  })

  it.each(['Manter a atual', 'Cancelar'])('%s volta para onde a pessoa estava, sem criar cartões', async (nome) => {
    guardar()
    rotas['/api/aula'] = (p) => fluxo(p.sinal).resposta
    abrir('/biblioteca')
    irPara(preparado())
    if (nome === 'Manter a atual') fireEvent.click(screen.getByRole('link', { name: nome }))
    else {
      clicar('Refazer a aula')
      await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
      clicar(nome)
    }
    await waitFor(() => expect(onde()).toBe('/biblioteca'))
    expect(memoria.listar()).toEqual([])
  })

  it('aberta direto pelo endereço, Manter a atual vai ao início', () => {
    window.history.replaceState(null, '', preparado())
    esquecerOrigem()
    guardar()
    abrir(preparado())
    fireEvent.click(screen.getByRole('link', { name: 'Manter a atual' }))
    expect(onde()).toBe('/')
    expect(memoria.listar()).toEqual([])
  })

  it.each(['Hub de ensino', 'Trocar de vídeo'])('durante a geração, "%s" pede confirmação antes de cancelar', async (nome) => {
    guardar()
    rotas['/api/aula'] = (p) => fluxo(p.sinal).resposta
    abrir(preparado())
    clicar('Refazer a aula')
    await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
    const sinal = chamadas('/api/aula')[0]!.sinal!
    fireEvent.click(screen.getByRole('link', { name: nome }))
    expect(onde()).toBe(preparado())
    expect(sinal.aborted).toBe(false)
    clicar('Continuar preparando')
    expect(screen.queryByRole('button', { name: 'Sair e cancelar' })).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: nome }))
    clicar('Sair e cancelar')
    await waitFor(() => expect(onde()).toBe('/'))
    expect(sinal.aborted).toBe(true)
  })

  it('apagado em outra aba durante a geração: avisa no fim e guarda a aula paga como nova', async () => {
    guardar({ momentos: [{ id: 'm', t: 1, cenaId: null, nota: '', criadoEm: '2026' }] })
    const f = fluxo()
    rotas['/api/aula'] = () => f.resposta
    abrir(preparado())
    clicar('Refazer a aula')
    await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
    guardados.remover(ID5)
    await f.enviar(pronta)
    expect(await screen.findByText(/foi removido em outra aba/)).toBeTruthy()
    expect(guardados.ler(ID5)).toMatchObject({ momentos: [], parouEm: 0 })
  })

  it('sem espaço, os cartões recomeçam quando a aula nova for guardada', async () => {
    guardar()
    localStorage.setItem(`hub:cartoes:v1:${ID5}`, JSON.stringify([cartao('velho')]))
    const f = fluxo()
    rotas['/api/aula'] = () => f.resposta
    abrir(preparado())
    clicar('Refazer a aula')
    await waitFor(() => expect(chamadas('/api/aula')).toHaveLength(1))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError')
    })
    await f.enviar(pronta)
    expect(await screen.findByText(/Não deu para guardar/)).toBeTruthy()
    expect(memoria.listar().map((c) => c.cartaoId)).toEqual(['velho'])
    vi.mocked(Storage.prototype.setItem).mockRestore()
    guardarOuManter(aulaEmMemoria(ID5)!)
    expect(memoria.listar()).toEqual([])
  })
})
