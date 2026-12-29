// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement, StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { videoPronto } from '../shared/aulaPronta'
import { aulaParabola, aulaParada } from '../shared/exemplos'
import { App } from './App'
import { comCalma } from './cliqueCalmo'
import { guardarCartoesDaResposta } from './cartoesDeResposta'
import { guardados, type Guardado } from './guardados'
import { memoria } from './memoria'
import { cancelar } from './preparo'
import { apagarVideo, trocarAula } from './refazer'

const ID = 'ffffffffffa'
const cenas = aulaParada.cenas.filter((c) => !c.soEstudante && c.inicio !== null)
const momento = (t: number, cenaId: string | null) => ({ id: `m${t}`, t, cenaId, nota: `nota ${t}`, criadoEm: '2026-12-28T10:00:00.000Z' })

const registro = (mudancas: Partial<Guardado> = {}): Guardado => ({
  legenda: { videoId: ID, titulo: 'Parada no pronto-socorro', duracao: 522, idioma: 'pt', temTempos: true, falas: [{ inicio: 48, texto: 'oi' }] },
  aula: aulaParabola,
  nivel: 'curioso',
  momento: 'no-final',
  parouEm: 100,
  terminou: true,
  respostas: { 0: 1 },
  momentos: [momento(cenas[1]!.inicio! + 1, 'cena-velha'), momento(0, 'cena-velha')],
  provedor: 'claude',
  atualizadoEm: '2026-12-28T10:00:00.000Z',
  ...mudancas,
})

describe('trocarAula', () => {
  it('mantém o ponto do vídeo e os momentos, religa cada um à cena daquele tempo e limpa as respostas', () => {
    const nova = trocarAula(registro(), aulaParada, 'openai')
    expect(nova).toMatchObject({ aula: aulaParada, provedor: 'openai', parouEm: 100, terminou: true, respostas: {}, momento: 'no-final' })
    expect(nova.momentos).toEqual([
      { ...momento(cenas[1]!.inicio! + 1, cenas[1]!.id) },
      { ...momento(0, null) },
    ])
    expect(nova.atualizadoEm).not.toBe(registro().atualizadoEm)
  })

  it('apagar um vídeo leva a aula e os cartões', () => {
    localStorage.clear()
    guardados.salvar(registro())
    memoria.incluir(ID, aulaParabola, 'curioso', '2026-12-28')
    apagarVideo(ID)
    expect(guardados.ler(ID)).toBeNull()
    expect(memoria.listar()).toEqual([])
  })
})

type Pedido = { caminho: string; corpo: any; sinal?: AbortSignal }
let pedidos: Pedido[]
let rotas: Record<string, (p: Pedido) => unknown>
const json = (dados: unknown) => new Response(JSON.stringify(dados), { headers: { 'content-type': 'application/json' } })
const linhas = (...l: object[]) => new Response(l.map((x) => JSON.stringify(x)).join('\n') + '\n')
const pronta = { aula: aulaParada, uso: { entrada: 1, saida: 1 }, custo: 0.1234 }

describe('Refazer a aula', () => {
  beforeEach(() => {
    localStorage.clear()
    pedidos = []
    rotas = {
      '/api/conexoes': () => json([{ provedor: 'claude', modo: 'chave', final: 'AAAA', ativa: true }]),
      '/api/video': () => json({ ok: true, valor: { videoId: ID, titulo: 'Parada no pronto-socorro' } }),
      '/api/aula': () => linhas({ etapa: 'assuntos' }, pronta),
    }
    vi.stubGlobal('fetch', async (caminho: string, opcoes: RequestInit = {}) => {
      const pedido = { caminho, corpo: opcoes.body ? JSON.parse(String(opcoes.body)) : undefined, sinal: opcoes.signal ?? undefined }
      pedidos.push(pedido)
      return rotas[caminho]!(pedido)
    })
    guardados.salvar(registro())
    memoria.incluir(ID, aulaParabola, 'curioso', '2026-12-28')
  })
  afterEach(() => {
    cleanup()
    cancelar()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function abrir(endereco = `/preparar/${ID}?refazer=1`) {
    window.history.replaceState(null, '', endereco)
    return render(createElement(StrictMode, null, createElement(App)))
  }
  const geracoes = () => pedidos.filter((p) => p.caminho === '/api/aula')
  const confirmar = () => comCalma(() => fireEvent.click(screen.getByRole('button', { name: 'Refazer a aula' })))
  const intacta = () => {
    expect(guardados.ler(ID)).toEqual(registro())
    expect(memoria.listar().length).toBeGreaterThan(0)
  }

  it('avisa que usa a conta de IA e é cobrado, e não gasta sem a confirmação', async () => {
    abrir()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Refazer a aula')
    expect(screen.getByText(/usa a sua conta de IA.*cobrado/)).toBeTruthy()
    await act(async () => {})
    expect(geracoes()).toHaveLength(0)
    intacta()
  })

  it('gera com a legenda guardada, troca a aula e reinicia os cartões', async () => {
    abrir()
    confirmar()
    await screen.findByRole('button', { name: 'Assistir agora' })
    expect(geracoes()).toHaveLength(1)
    expect(geracoes()[0]!.corpo.refazer).toBe(true)
    expect(pedidos.some((p) => p.caminho === '/api/legenda')).toBe(false)
    expect(guardados.ler(ID)).toMatchObject({ aula: aulaParada, parouEm: 100, respostas: {} })
    expect(guardados.ler(ID)!.momentos.map((m) => m.nota)).toEqual(registro().momentos.map((m) => m.nota))
    expect(memoria.listar()).toEqual([])
  })

  it('falha deixa a aula antiga, e dá para tentar de novo', async () => {
    rotas['/api/aula'] = () => linhas({ erro: 'limite' })
    abrir()
    confirmar()
    await screen.findByRole('button', { name: 'Tentar de novo' })
    intacta()
    rotas['/api/aula'] = () => linhas(pronta)
    comCalma(() => fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' })))
    await waitFor(() => expect(guardados.ler(ID)!.aula).toEqual(aulaParada))
    expect(memoria.listar()).toEqual([])
  })

  it('cancelar interrompe o pedido, deixa a aula antiga e volta à revisão', async () => {
    rotas['/api/aula'] = () => new Promise(() => {})
    abrir(`/revisao/${ID}`)
    fireEvent.click(screen.getByRole('link', { name: 'Refazer a aula' }))
    confirmar()
    await waitFor(() => expect(geracoes()).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(geracoes()[0]!.sinal!.aborted).toBe(true)
    expect(window.location.pathname).toBe(`/revisao/${ID}`)
    intacta()
  })

  it('sem conta conectada, vai a Conectar IA e volta para cá', async () => {
    rotas['/api/conexoes'] = () => json([])
    abrir()
    confirmar()
    await waitFor(() => expect(window.location.pathname).toBe('/conectar'))
    expect(new URLSearchParams(window.location.search).get('voltar')).toBe(`/preparar/${ID}?refazer=1`)
    intacta()
  })

  it('sem espaço para guardar, a antiga continua guardada e a nova vale nesta aba', async () => {
    abrir()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError')
    })
    confirmar()
    await screen.findByText(/vale só enquanto esta aba estiver aberta/)
    intacta()
    fireEvent.click(screen.getByRole('button', { name: 'Assistir agora' }))
    expect(screen.queryAllByText(aulaParada.mapa.raiz).length + screen.queryAllByText('Resumo e mapa completo').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('link', { name: 'Resumo e mapa completo' }))
    expect(screen.getByText(aulaParada.resumo.curioso)).toBeTruthy()
  })

  it('a revisão oferece refazer; a aula pronta, não; vídeo sem aula volta ao início', async () => {
    abrir(`/revisao/${ID}`)
    expect(screen.getByRole('link', { name: 'Refazer a aula' }).getAttribute('href')).toBe(`/preparar/${ID}?refazer=1`)
    cleanup()
    abrir(`/revisao/${videoPronto.id}`)
    expect(screen.queryByRole('link', { name: 'Refazer a aula' })).toBeNull()
    cleanup()
    abrir(`/preparar/nnnnnnnnnnn?refazer=1`)
    await waitFor(() => expect(window.location.pathname).toBe('/'))
    expect(geracoes()).toHaveLength(0)
  })
})

describe('remover um vídeo', () => {
  it('avisa o servidor para esquecer a aula e os temas; sem servidor, a remoção local acontece', async () => {
    const pedir = vi.fn(async () => {
      throw new Error('sem servidor')
    })
    vi.stubGlobal('fetch', pedir)
    localStorage.setItem('hub:v1:abcdefghijk', 'x')
    apagarVideo('abcdefghijk')
    await act(async () => {})
    expect(pedir).toHaveBeenCalledWith('/api/acervo/abcdefghijk', expect.objectContaining({ method: 'DELETE' }))
    expect(localStorage.getItem('hub:v1:abcdefghijk')).toBeNull()
    vi.unstubAllGlobals()
  })
})

describe('remover o vídeo', () => {
  it('tira também os cartões das respostas dadas sobre ele', () => {
    localStorage.clear()
    const resposta = (videoId: string) => ({ titulo: 't', videoId, cartoes: [{ frente: videoId, verso: 'v', soEstudante: false }] }) as never
    guardarCartoesDaResposta(resposta('aaaaaaaaaaa'), 'curioso', '2027-01-01')
    guardarCartoesDaResposta(resposta('bbbbbbbbbbb'), 'curioso', '2027-01-01')
    vi.stubGlobal('fetch', async () => new Response('{}'))
    apagarVideo('aaaaaaaaaaa')
    expect(memoria.listar()).toHaveLength(1)
    vi.unstubAllGlobals()
  })
})
