// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Conexao } from '../../shared/tipos'
import { App } from '../App'
import { cancelar } from '../preparo'

const CHAVE = 'sk-ant-api03-SEGREDO-de-teste-AAAA'
const chaveClaude: Conexao = { provedor: 'claude', modo: 'chave', final: 'AAAA', ativa: true }
const chaveOpenAI: Conexao = { provedor: 'openai', modo: 'chave', final: 'BBBB', ativa: false }
const login: Conexao = { provedor: 'claude', modo: 'login', final: null, ativa: true }

let lista: Conexao[]
let pedidos: { caminho: string; corpo: any }[]
let rotas: Record<string, (corpo: any) => unknown>
const json = (dados: unknown, status = 200) => new Response(JSON.stringify(dados), { status })

beforeEach(() => {
  localStorage.clear()
  lista = []
  pedidos = []
  rotas = {
    '/api/conexoes': () => json(lista),
    '/api/conexoes/youtube': () => json({ final: null }),
    '/api/conexoes/chave': (c) => {
      lista = [{ provedor: c.provedor, modo: 'chave', final: c.chave.slice(-4), ativa: true }]
      return json({ ok: true, valor: lista })
    },
    '/api/conexoes/login': () => json({ ok: true, valor: (lista = [login]) }),
    '/api/conexoes/remover': (c) => json({ ok: true, valor: (lista = lista.filter((x) => x.provedor !== c.provedor)) }),
    '/api/conexoes/ativar': (c) => json({ ok: true, valor: (lista = lista.map((x) => ({ ...x, ativa: x.provedor === c.provedor }))) }),
    '/api/conexoes/testar': () => json({ ok: true, valor: null }),
    '/api/legenda': () => new Promise(() => {}),
  }
  vi.stubGlobal('fetch', async (caminho: string, opcoes: RequestInit = {}) => {
    const corpo = opcoes.body ? JSON.parse(String(opcoes.body)) : undefined
    pedidos.push({ caminho, corpo })
    return rotas[caminho]!(corpo)
  })
})
afterEach(() => {
  cleanup()
  cancelar()
  vi.unstubAllGlobals()
})

function abrir(endereco = '/conectar') {
  window.history.replaceState(null, '', endereco)
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
const cartao = (nome: RegExp) => within(screen.getByRole('region', { name: nome }))
const LOGIN = /Login do Claude Console/
const CLAUDE = /Chave da API do Claude/
const OPENAI = /Chave da API da OpenAI/
const campo = (nome: RegExp) => cartao(nome).getByLabelText<HTMLInputElement>('Chave')
function salvar(nome: RegExp, chave: string) {
  fireEvent.change(campo(nome), { target: { value: chave } })
  fireEvent.click(cartao(nome).getByRole('button', { name: 'Salvar' }))
}

/** O botão só vale depois que se sabe o que há guardado. */
async function entrarPeloLogin() {
  const botao = cartao(LOGIN).getByRole<HTMLButtonElement>('button', { name: 'Usar o login deste computador' })
  await waitFor(() => expect(botao.disabled).toBe(false))
  fireEvent.click(botao)
}

describe('Conectar IA', () => {
  it('login primeiro, depois as chaves, com os passos e os links oficiais em aba nova', async () => {
    abrir()
    await waitFor(() => expect(pedidos.length).toBeGreaterThan(0))
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      expect.stringMatching(LOGIN),
      'Plano do ChatGPT',
      expect.stringMatching(CLAUDE),
      expect.stringMatching(OPENAI),
      'Busca de vídeos no YouTube',
    ])
    expect(cartao(LOGIN).getByText('ant auth login')).toBeTruthy()
    for (const [nome, url] of [[CLAUDE, 'https://platform.claude.com/'], [OPENAI, 'https://platform.openai.com/api-keys']] as const) {
      const link = cartao(nome).getByRole('link')
      expect([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]).toEqual([url, '_blank', 'noopener noreferrer'])
    }
    expect(screen.getByText(/cobrado na conta/)).toBeTruthy()
    expect(screen.getByText(/texto simples neste computador/)).toBeTruthy()
    expect(document.title).toBe('Conectar IA · Hub de ensino')
  })

  it('salva a chave, limpa o campo e mostra só os 4 últimos caracteres', async () => {
    abrir()
    expect(campo(CLAUDE).type).toBe('password')
    expect(campo(CLAUDE).autocomplete).toBe('new-password')
    salvar(CLAUDE, CHAVE)
    expect(await cartao(CLAUDE).findByText(/termina em AAAA/)).toBeTruthy()
    expect(campo(CLAUDE).value).toBe('')
    expect(document.body.innerHTML).not.toContain('SEGREDO')
    expect(JSON.stringify(localStorage) + window.location.href).not.toContain('SEGREDO')
    expect(pedidos.find((p) => p.caminho === '/api/conexoes/chave')!.corpo).toEqual({ provedor: 'claude', chave: CHAVE })
  })

  it('chave recusada mostra o motivo do servidor e não apaga o que foi digitado', async () => {
    rotas['/api/conexoes/chave'] = () => json({ ok: false, erro: 'chave-invalida', mensagem: 'Essa chave é do Claude. Cole no campo do Claude.' }, 400)
    abrir()
    salvar(OPENAI, CHAVE)
    expect((await cartao(OPENAI).findByRole('alert')).textContent).toBe('Essa chave é do Claude. Cole no campo do Claude.')
    expect(campo(OPENAI).value).toBe(CHAVE)
  })

  it('remover pede confirmação', async () => {
    lista = [chaveClaude]
    abrir()
    fireEvent.click(await cartao(CLAUDE).findByRole('button', { name: 'Remover' }))
    expect(pedidos.some((p) => p.caminho === '/api/conexoes/remover')).toBe(false)
    fireEvent.click(cartao(CLAUDE).getByRole('button', { name: 'Confirmar remoção' }))
    await waitFor(() => expect(cartao(CLAUDE).queryByText(/termina em/)).toBeNull())
  })

  it('escolhe qual das conexões usar', async () => {
    lista = [chaveClaude, chaveOpenAI]
    abrir()
    fireEvent.click(await cartao(OPENAI).findByRole('button', { name: 'Usar esta' }))
    expect(await cartao(CLAUDE).findByRole('button', { name: 'Usar esta' })).toBeTruthy()
    expect(cartao(OPENAI).getByText(/em uso/)).toBeTruthy()
  })

  it.each([
    ['sem-acesso', /recusou a chave/],
    ['sem-credito', /sem crédito/],
    ['limite', /limitou os pedidos/],
    ['indisponivel', /não respondeu/],
  ])('teste da chave com "%s"', async (erro, mensagem) => {
    lista = [chaveClaude]
    rotas['/api/conexoes/testar'] = () => json({ ok: false, erro })
    abrir()
    fireEvent.click(await cartao(CLAUDE).findByRole('button', { name: 'Testar' }))
    expect((await cartao(CLAUDE).findByRole('alert')).textContent).toMatch(mensagem)
  })

  it('o login só aparece funcionando depois do teste; sem acesso, manda entrar de novo', async () => {
    rotas['/api/conexoes/testar'] = () => json({ ok: false, erro: 'sem-acesso' })
    abrir()
    await entrarPeloLogin()
    expect((await cartao(LOGIN).findByRole('alert')).textContent).toMatch(/ant auth login.*de novo/)
    expect(cartao(LOGIN).queryByText(/Funcionando/)).toBeNull()
    rotas['/api/conexoes/testar'] = () => json({ ok: true, valor: null })
    fireEvent.click(cartao(LOGIN).getByRole('button', { name: 'Testar' }))
    expect(await cartao(LOGIN).findByText(/Funcionando/)).toBeTruthy()
  })

  it('a chave do Claude substitui o login, e o aviso do login some', async () => {
    rotas['/api/conexoes/testar'] = () => json({ ok: false, erro: 'sem-acesso' })
    abrir()
    await entrarPeloLogin()
    await cartao(LOGIN).findByRole('alert')
    salvar(CLAUDE, CHAVE)
    await cartao(CLAUDE).findByText(/termina em AAAA/)
    expect(cartao(LOGIN).queryByRole('alert')).toBeNull()
  })

  it('o login sem acesso repete o mesmo comando que a tela mostra', async () => {
    rotas['/api/conexoes/comando-do-login'] = () => json({ comando: '& "C:\\ant\\ant.exe" auth login' })
    rotas['/api/conexoes/testar'] = () => json({ ok: false, erro: 'sem-acesso' })
    abrir()
    await cartao(LOGIN).findByText('& "C:\\ant\\ant.exe" auth login')
    await entrarPeloLogin()
    expect((await cartao(LOGIN).findByRole('alert')).textContent).toContain('“& "C:\\ant\\ant.exe" auth login”')
  })

  it('avisa que o arquivo das conexões estava ilegível', async () => {
    rotas['/api/conexoes/aviso'] = () => json({ aviso: 'O arquivo das conexões estava ilegível.' })
    abrir()
    expect(await screen.findByText('O arquivo das conexões estava ilegível.')).toBeTruthy()
  })

  it('a chave do YouTube com o servidor fora diz o mesmo que o resto do hub', async () => {
    abrir()
    rotas['/api/conexoes/youtube'] = () => Promise.reject(new TypeError('fetch failed'))
    const youtube = () => cartao(/Busca de vídeos no YouTube/)
    fireEvent.change(youtube().getByLabelText('Chave do YouTube'), { target: { value: 'AIzaSy-teste-de-chave-1234' } })
    fireEvent.click(youtube().getByRole('button', { name: 'Salvar' }))
    expect((await youtube().findByRole('alert')).textContent).toContain('npm start')
  })

  it('login com chave nas variáveis do computador avisa para onde vai o uso', async () => {
    lista = [{ ...login, chaveNoAmbiente: true }]
    abrir()
    expect(await cartao(LOGIN).findByText(/o uso vai para a conta dessa chave/)).toBeTruthy()
  })

  it('volta ao vídeo escolhido, com as escolhas, depois de conectar', async () => {
    abrir(`/conectar?voltar=${encodeURIComponent('/preparar/aircAruvnKk?nivel=estudante&momento=no-final')}`)
    expect(screen.queryByRole('button', { name: 'Preparar o vídeo escolhido' })).toBeNull()
    salvar(CLAUDE, CHAVE)
    fireEvent.click(await screen.findByRole('button', { name: 'Preparar o vídeo escolhido' }))
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/preparar/aircAruvnKk?nivel=estudante&momento=no-final'))
    expect(pedidos.filter((p) => p.caminho === '/api/legenda')).toHaveLength(1)
  })

  it('só volta para endereços do próprio hub', async () => {
    lista = [chaveClaude]
    abrir(`/conectar?voltar=${encodeURIComponent('https://exemplo.invalid/preparar/aircAruvnKk?x')}`)
    await cartao(CLAUDE).findByText(/termina em/)
    expect(screen.queryByRole('button', { name: 'Preparar o vídeo escolhido' })).toBeNull()
  })

  it('servidor fora do ar: avisa e deixa tentar de novo', async () => {
    rotas['/api/conexoes'] = () => Promise.reject(new TypeError('fetch failed'))
    abrir()
    expect(await screen.findByText(/falar com o servidor do hub/)).toBeTruthy()
    rotas['/api/conexoes'] = () => json([chaveClaude])
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await cartao(CLAUDE).findByText(/termina em AAAA/)).toBeTruthy()
  })
})

describe('Conectar IA: cuidados', () => {
  it('com chave do Claude guardada, usar o login pede confirmação e avisa que a chave será apagada', async () => {
    lista = [chaveClaude]
    abrir()
    await cartao(CLAUDE).findByText(/termina em AAAA/)
    fireEvent.click(cartao(LOGIN).getByRole('button', { name: 'Usar o login deste computador' }))
    expect(pedidos.some((p) => p.caminho === '/api/conexoes/login')).toBe(false)
    fireEvent.click(cartao(LOGIN).getByRole('button', { name: /apagar a chave guardada/ }))
    await waitFor(() => expect(pedidos.some((p) => p.caminho === '/api/conexoes/login')).toBe(true))
  })

  it('erro de teste desconhecido tem um texto', async () => {
    lista = [chaveClaude]
    rotas['/api/conexoes/testar'] = () => json({ ok: false, erro: 'outra-coisa' })
    abrir()
    fireEvent.click(await cartao(CLAUDE).findByRole('button', { name: 'Testar' }))
    expect((await cartao(CLAUDE).findByRole('alert')).textContent).toBe('O teste não passou. Tente de novo.')
  })

  it('vindo de "Começar", diz por que se chegou aqui; sem vídeo escolhido, não', async () => {
    const aviso = /preparar o vídeo escolhido é preciso/
    abrir(`/conectar?voltar=${encodeURIComponent('/preparar/aircAruvnKk?nivel=curioso&momento=ao-vivo')}`)
    expect(screen.getByText(aviso)).toBeTruthy()
    cleanup()
    abrir()
    expect(screen.queryByText(aviso)).toBeNull()
  })

  it('o botão de preparar fica ocupado, e uma resposta atrasada não puxa a pessoa de volta', async () => {
    lista = [chaveClaude]
    abrir(`/conectar?voltar=${encodeURIComponent('/preparar/aircAruvnKk?nivel=curioso&momento=ao-vivo')}`)
    const preparar = await screen.findByRole<HTMLButtonElement>('button', { name: 'Preparar o vídeo escolhido' })
    let responder!: (r: Response) => void
    rotas['/api/conexoes'] = () => new Promise<Response>((r) => (responder = r))
    fireEvent.click(preparar)
    expect(preparar.disabled).toBe(true)
    fireEvent.click(screen.getByRole('link', { name: 'Voltar ao início' }))
    await act(async () => responder(json(lista)))
    expect(window.location.pathname).toBe('/')
    expect(pedidos.some((p) => p.caminho === '/api/legenda')).toBe(false)
  })
})

describe('Conectar IA: antes de saber o que há guardado', () => {
  it('não dá para usar o login', async () => {
    rotas['/api/conexoes'] = () => new Promise(() => {})
    abrir()
    expect(cartao(LOGIN).getByRole<HTMLButtonElement>('button', { name: 'Usar o login deste computador' }).disabled).toBe(true)
  })
})

describe('chave do YouTube', () => {
  const YOUTUBE = 'AIzaSEGREDO-youtube-0123456789WXYZ'
  const secao = () => cartao(/Busca de vídeos no YouTube/)

  it('é opcional e gratuita; salva sem voltar para a tela, e dá para remover em dois cliques', async () => {
    let final: string | null = null
    rotas['/api/conexoes/youtube'] = (corpo) => {
      if (corpo === undefined) return json({ final })
      final = corpo.chave ? corpo.chave.slice(-4) : null
      return json({ ok: true, valor: { final } })
    }
    abrir()
    expect(secao().getByText(/opcional e gratuita/i)).toBeTruthy()
    expect(secao().getByRole('link', { name: /console.cloud.google.com/ }).getAttribute('rel')).toBe('noopener noreferrer')
    const campoDaChave = secao().getByLabelText<HTMLInputElement>('Chave do YouTube')
    fireEvent.change(campoDaChave, { target: { value: YOUTUBE } })
    fireEvent.click(secao().getByRole('button', { name: 'Salvar' }))
    expect(await secao().findByText(/termina em WXYZ/)).toBeTruthy()
    expect(campoDaChave.value).toBe('')
    expect(document.body.textContent).not.toContain('SEGREDO')
    fireEvent.click(secao().getByRole('button', { name: 'Remover' }))
    fireEvent.click(secao().getByRole('button', { name: 'Confirmar remoção' }))
    await waitFor(() => expect(secao().queryByText(/termina em/)).toBeNull())
  })

  it('chave recusada mostra o motivo', async () => {
    rotas['/api/conexoes/youtube'] = (corpo) =>
      corpo === undefined ? json({ final: null }) : json({ ok: false, erro: 'chave-invalida', mensagem: 'A chave parece curta.' }, 400)
    abrir()
    fireEvent.change(secao().getByLabelText('Chave do YouTube'), { target: { value: 'x' } })
    fireEvent.click(secao().getByRole('button', { name: 'Salvar' }))
    expect(await secao().findByText('A chave parece curta.')).toBeTruthy()
  })
})

describe('Continuar com ChatGPT', () => {
  const doChatGPT: Conexao = { provedor: 'openai', modo: 'login', final: null, ativa: true }
  let estado: { situacao: string; motivo: string | null; conectada: boolean }
  let aba: { location: string; opener: unknown; close: () => void }

  beforeEach(() => {
    estado = { situacao: 'parado', motivo: null, conectada: false }
    aba = { location: '', opener: window, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(aba as never)
    rotas['/api/chatgpt'] = () => json(estado)
    rotas['/api/chatgpt/comecar'] = () => ((estado = { ...estado, situacao: 'esperando' }), json({ url: 'https://auth.openai.com/api/accounts/authorize?x=1' }))
    rotas['/api/chatgpt/cancelar'] = () => json((estado = { ...estado, situacao: 'parado' }))
  })
  afterEach(() => vi.restoreAllMocks())

  const CARTAO = /Plano do ChatGPT/
  const continuar = () => cartao(CARTAO).getByRole('button', { name: 'Continuar com ChatGPT' })
  const entrarNo = () => {
    lista = [doChatGPT]
    estado = { situacao: 'conectado', motivo: null, conectada: true }
  }

  it('o botão leva o logo oficial, que o leitor de tela não repete', async () => {
    abrir()
    const logo = (await waitFor(continuar)).querySelector('img')
    expect(logo?.getAttribute('src')).toMatch(/chatgpt-logo-white|^data:image\/svg/)
    expect(logo?.getAttribute('alt')).toBe('')
  })

  it('o aviso do plano é modal, e fechar devolve o foco à tela', async () => {
    const modal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', '') })
    HTMLDialogElement.prototype.showModal = modal
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
    abrir()
    const b = await waitFor(continuar)
    await waitFor(() => expect((b as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(b)
    await waitFor(() => expect(aba.location).toContain('authorize'))
    entrarNo()
    await screen.findByRole('dialog', {}, { timeout: 3000 })
    expect(modal).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Entendi' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).not.toBe(document.body)
    delete (HTMLDialogElement.prototype as { showModal?: unknown }).showModal
    delete (HTMLDialogElement.prototype as { close?: unknown }).close
  })

  it('diz o que vale, abre a entrada em outra aba e conecta; o aviso do plano aparece uma vez', async () => {
    abrir()
    const b = await waitFor(continuar)
    expect(cartao(CARTAO).getByText(/conta no seu plano do ChatGPT/).textContent).toContain('aplicativo local')
    expect(b.hasAttribute('data-oai-siwc-button')).toBe(true)
    await waitFor(() => expect((b as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(b)
    await waitFor(() => expect(aba.location).toBe('https://auth.openai.com/api/accounts/authorize?x=1'))
    expect(aba.opener).toBeNull()
    expect(await cartao(CARTAO).findByRole('button', { name: 'Cancelar' })).toBeTruthy()
    entrarNo()
    expect(await screen.findByRole('dialog', { name: 'Você está usando o seu plano do ChatGPT' }, { timeout: 3000 })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Entendi' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(cartao(CARTAO).getByText(/em uso/)).toBeTruthy()
    expect(cartao(CARTAO).getByRole('link', { name: 'Gerenciar uso' }).getAttribute('href')).toBe('https://chatgpt.com/settings/usage')
    cleanup()
    abrir()
    await waitFor(() => expect(cartao(CARTAO).getByRole('button', { name: 'Sair' })).toBeTruthy())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['recusado', 'negado', /Você não autorizou/],
    ['recusado', 'sem-plano', /sem permitir o uso do plano/],
    ['erro', 'prazo', /passou de 5 minutos/],
    ['erro', 'falha', /não foi concluída/],
  ])('%s (%s): diz o motivo e deixa tentar de novo', async (situacao, motivo, texto) => {
    estado = { situacao, motivo, conectada: false }
    abrir()
    await waitFor(() => expect(cartao(CARTAO).getByRole('alert').textContent).toMatch(texto))
    expect(continuar()).toBeTruthy()
  })

  it('login vencido é avisado, e o caminho de volta ao vídeo continua', async () => {
    lista = [doChatGPT]
    abrir('/conectar?voltar=' + encodeURIComponent('/preparar/neP2J172XDs?nivel=curioso'))
    await waitFor(() => expect(cartao(CARTAO).getByRole('alert').textContent).toContain('venceu'))
    expect(screen.queryByRole('button', { name: 'Preparar o vídeo escolhido' })).toBeNull()
    expect(screen.getByText(/depois você volta a ele/)).toBeTruthy()
  })

  it.each([
    ['depois de sair', { situacao: 'parado', motivo: null }],
    ['em outra-conta', { situacao: 'erro', motivo: 'outra-conta' }],
    ['em sem-plano', { situacao: 'recusado', motivo: 'sem-plano' }],
  ])('havendo registro, "Usar outra conta" aparece %s', async (_n, como) => {
    rotas['/api/chatgpt'] = () => json({ ...como, conectada: false, registrada: true })
    abrir()
    await waitFor(() => expect(cartao(CARTAO).getByRole('button', { name: 'Usar outra conta' })).toBeTruthy())
  })

  it('com uma entrada feita, "Usar outra conta" começa um registro novo', async () => {
    lista = [{ provedor: 'openai', modo: 'login', final: null, ativa: true }]
    rotas['/api/chatgpt'] = () => json({ situacao: 'parado', motivo: null, conectada: true, registrada: true })
    abrir()
    fireEvent.click(await waitFor(() => cartao(CARTAO).getByRole('button', { name: 'Usar outra conta' })))
    await waitFor(() => expect(aoServidor('/api/chatgpt/comecar')[0]!.corpo).toEqual({ outraConta: true }))
  })

  it('"Usar outra conta" não apaga a chave da OpenAI sem perguntar', async () => {
    lista = [chaveOpenAI]
    rotas['/api/chatgpt'] = () => json({ situacao: 'parado', motivo: null, conectada: false, registrada: true })
    abrir()
    const outra = await waitFor(() => cartao(CARTAO).getByRole<HTMLButtonElement>('button', { name: 'Usar outra conta' }))
    await waitFor(() => expect(outra.disabled).toBe(false))
    fireEvent.click(outra)
    expect(aoServidor('/api/chatgpt/comecar')).toHaveLength(0)
    fireEvent.click(cartao(CARTAO).getByRole('button', { name: 'Confirmar: apagar a chave guardada da OpenAI' }))
    await waitFor(() => expect(aoServidor('/api/chatgpt/comecar')[0]!.corpo).toEqual({ outraConta: true }))
  })

  it('com uma chave guardada da OpenAI, avisa antes de apagar; "Sair" tira o login', async () => {
    lista = [chaveOpenAI]
    abrir()
    await waitFor(() => expect((continuar() as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(continuar())
    expect(aoServidor('/api/chatgpt/comecar')).toHaveLength(0)
    expect(cartao(CARTAO).getByRole('button', { name: /apagar a chave guardada da OpenAI/ })).toBeTruthy()
    cleanup()
    entrarNo()
    abrir()
    fireEvent.click(await waitFor(() => cartao(CARTAO).getByRole('button', { name: 'Sair' })))
    fireEvent.click(cartao(CARTAO).getByRole('button', { name: 'Confirmar saída' }))
    await waitFor(() => expect(aoServidor('/api/conexoes/remover')).toHaveLength(1))
  })

  const aoServidor = (c: string) => pedidos.filter((p) => p.caminho === c)
})

describe('o comando do login do Claude', () => {
  it('mostra o que o servidor indica para este computador, com botão de copiar', async () => {
    const copiar = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: copiar } })
    const comando = '& "$env:USERPROFILE\\bin\\ant.exe" auth login'
    rotas['/api/conexoes/comando-do-login'] = () => json({ comando })
    abrir()
    await waitFor(() => expect(cartao(LOGIN).getByText(comando)).toBeTruthy())
    fireEvent.click(cartao(LOGIN).getByRole('button', { name: 'Copiar o comando' }))
    await waitFor(() => expect(copiar).toHaveBeenCalledWith(comando))
    expect(await cartao(LOGIN).findByText('Copiado.')).toBeTruthy()
  })
})
