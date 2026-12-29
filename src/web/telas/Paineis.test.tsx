// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../../shared/exemplos'
import { App } from '../App'
import { esquecerDaAba, guardarOuManter } from '../aulasDaAba'
import { abrirCanal, type Comando, type Estado } from '../canal'
import { CanalFalso } from '../canalFalso'
import { guardados } from '../guardados'
import type { PropsDoPlayer } from '../partes/Player'
import { emMinutos } from '../partes/tempo'
import { Assistir } from './Assistir'

const ID = 'abcdefghijk'
const [, fv, , assistolia] = aulaParada.cenas
const inicio = (c: typeof fv) => c!.inicio!

let agora = 0
let player: PropsDoPlayer
const controle = {
  tempo: () => agora,
  duracao: () => 522,
  irPara: vi.fn(),
  tocar: vi.fn(() => player.aoEstado('tocando')),
  pausar: vi.fn(() => player.aoEstado('pausado')),
}
function PlayerFalso(props: PropsDoPlayer) {
  player = props
  return <div />
}
const guardar = () =>
  guardados.salvar({
    legenda: { videoId: ID, titulo: 'Parada', duracao: 522, idioma: 'pt', temTempos: true, falas: [] },
    aula: aulaParada, nivel: 'curioso', momento: 'ao-vivo', parouEm: 0, terminou: false,
    respostas: {}, momentos: [], provedor: 'claude', atualizadoEm: '2026-12-28T10:00:00.000Z',
  })
const passar = (ms: number) => {
  for (let i = 0; i < ms; i += 250) act(() => void vi.advanceTimersByTime(250))
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  agora = 0
  vi.stubGlobal('BroadcastChannel', CanalFalso)
  vi.clearAllMocks()
})
afterEach(() => {
  cleanup()
  CanalFalso.abertos = []
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('a janela do vídeo', () => {
  const abrir = (janela: { closed: boolean; close(): void } | null) => {
    guardar()
    const open = vi.spyOn(window, 'open').mockReturnValue(janela as Window | null)
    render(<Assistir videoId={ID} busca="" Player={PlayerFalso} />)
    act(() => player.aoPronto(controle))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir painéis em outra janela' }))
    const paineis = abrirCanal(ID, new URL(String(open.mock.calls[0]![0]), 'http://h').searchParams.get('s')!)
    const estados: Estado[] = []
    paineis.aoEstado((e) => estados.push(e))
    return { open, paineis, estados, comandar: (c: Comando) => act(() => paineis.comandar(c)) }
  }
  const janela = () => ({ closed: false, close: vi.fn(function (this: { closed: boolean }) { this.closed = true }) })
  const painel = () => screen.queryByRole('complementary', { name: 'Painéis' })

  it('diz que os painéis estão na outra janela', () => {
    abrir(janela())
    expect(screen.getByText(/Os painéis estão na outra janela/)).toBeTruthy()
  })

  it('tira os painéis do lado e publica o estado, mesmo pausada', () => {
    const { open, estados } = abrir(janela())
    expect(open).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^/paineis/${ID}\\?s=\\w+$`)), expect.stringContaining(`hub-paineis-${ID}-`), expect.any(String))
    expect(painel()).toBeNull()
    expect(document.querySelector('.tela.separado')).toBeTruthy()
    estados.length = 0
    passar(1000)
    expect(estados).toHaveLength(4)
    expect(estados[0]).toMatchObject({ t: 0, nivel: 'curioso', tocando: false, fixadaId: null })
  })

  it('fechar a segunda janela devolve os painéis', () => {
    const j = janela()
    abrir(j)
    j.closed = true
    passar(500)
    expect(painel()).toBeTruthy()
  })

  it('nível, Fixar e juntar pedidos de lá valem aqui', () => {
    const j = janela()
    const { comandar, estados } = abrir(j)
    comandar({ tipo: 'nivel', nivel: 'estudante' })
    comandar({ tipo: 'fixar', cenaId: fv!.id })
    estados.length = 0
    comandar({ tipo: 'ola' })
    expect(estados.at(-1)).toMatchObject({ nivel: 'estudante', fixadaId: fv!.id })
    comandar({ tipo: 'juntar' })
    expect(j.close).toHaveBeenCalled()
    expect(painel()).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Soltar' })).toBeTruthy()
  })

  it('janela bloqueada mantém os painéis e avisa', () => {
    abrir(null)
    expect(painel()).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toMatch(/bloqueou a janela/)
  })
})

describe('a janela dos painéis', () => {
  function abrir() {
    guardar()
    const video = abrirCanal(ID)
    const comandos: Comando[] = []
    /** Falso: a janela do vídeo sumiu e não responde mais. */
    const vivo = { atual: true }
    const estado: Estado = { t: inicio(fv) + 1, nivel: 'curioso', fixadaId: null, tocando: true, aoVivo: true }
    video.aoComando((c) => {
      comandos.push(c)
      if (c.tipo === 'ola' && vivo.atual) video.publicar(estado)
    })
    const gravar = vi.spyOn(Storage.prototype, 'setItem')
    window.history.replaceState(null, '', `/paineis/${ID}`)
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
    return { vivo, comandos, gravar, publicar: (m: Partial<Estado>) => act(() => video.publicar({ ...estado, ...m })) }
  }
  const titulo = () => screen.queryByRole('heading', { level: 3 })?.textContent

  it('cumprimenta, mostra o que o vídeo mostra e nunca grava', () => {
    const { comandos, gravar, publicar } = abrir()
    expect(comandos).toContainEqual({ tipo: 'ola' })
    expect(titulo()).toBe(fv!.titulo.curioso)
    publicar({ t: inicio(assistolia) + 1 })
    expect(titulo()).toBe(assistolia!.titulo.curioso)
    publicar({ t: inicio(assistolia) + 1, nivel: 'estudante', fixadaId: fv!.id })
    expect(titulo()).toBe(fv!.titulo.estudante)
    passar(6000)
    window.dispatchEvent(new Event('pagehide'))
    expect(gravar).not.toHaveBeenCalled()
  })

  it('um salto na janela do vídeo chega pronto; a cena que chega sozinha entra animada', () => {
    const { publicar } = abrir()
    const entrando = () => document.querySelector('.explicacao .entrando') !== null
    publicar({ t: inicio(assistolia) + 1 })
    expect(titulo()).toBe(assistolia!.titulo.curioso)
    expect(entrando()).toBe(false)
    publicar({ t: inicio(assistolia) - 0.1 })
    publicar({ t: inicio(assistolia) + 0.2 })
    expect(titulo()).toBe(assistolia!.titulo.curioso)
    expect(entrando()).toBe(true)
  })

  it('nível, Fixar e juntar são pedidos à janela do vídeo', () => {
    const { comandos } = abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Estudante' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fixar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Juntar os painéis' }))
    expect(comandos).toEqual(expect.arrayContaining([{ tipo: 'nivel', nivel: 'estudante' }, { tipo: 'fixar', cenaId: fv!.id }, { tipo: 'juntar' }]))
  })

  it('janela do vídeo escondida, sem publicar, mas que responde: não foi fechada', () => {
    abrir()
    passar(20_000)
    expect(screen.queryByText(/foi fechada/)).toBeNull()
  })

  it('3 segundos sem estado: a janela do vídeo foi fechada; se voltar, continua', () => {
    const { publicar, vivo } = abrir()
    vivo.atual = false
    passar(2500)
    expect(screen.queryByText(/foi fechada/)).toBeNull()
    passar(1000)
    expect(screen.getByRole('alert').textContent).toContain('A janela do vídeo foi fechada.')
    expect(screen.getByRole('link', { name: 'Abrir o vídeo aqui' })).toBeTruthy()
    publicar({})
    expect(screen.queryByText(/foi fechada/)).toBeNull()
  })
})

describe('as duas janelas, itens da revisão', () => {
  const abrirVideo = (janela = { closed: false, close: vi.fn() }, preparar = guardar) => {
    preparar()
    const open = vi.spyOn(window, 'open').mockReturnValue(janela as never)
    const tela = render(<Assistir videoId={ID} busca="" Player={PlayerFalso} />)
    act(() => player.aoPronto(controle))
    return { open, janela, tela }
  }
  const abrirPaineis = () => fireEvent.click(screen.getByRole('button', { name: 'Abrir painéis em outra janela' }))
  const sessaoDe = (open: ReturnType<typeof abrirVideo>['open']) => new URL(String(open.mock.calls[0]![0]), 'http://h').searchParams.get('s')!

  it('cada janela de vídeo conversa só com os próprios painéis', () => {
    const { open } = abrirVideo()
    abrirPaineis()
    const s = sessaoDe(open)
    expect(s).toBeTruthy()
    const minha = abrirCanal(ID, s)
    const alheia = abrirCanal(ID, 'outra')
    const meus: Estado[] = []
    const dela: Estado[] = []
    minha.aoEstado((e) => meus.push(e))
    alheia.aoEstado((e) => dela.push(e))
    passar(500)
    expect(meus.length).toBeGreaterThan(0)
    expect(dela).toEqual([])
    act(() => alheia.comandar({ tipo: 'nivel', nivel: 'estudante' }))
    expect(screen.getByRole('button', { name: 'Curioso' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('sem a aula guardada no navegador, não há o botão da outra janela', () => {
    guardar()
    const registro = guardados.ler(ID)!
    vi.restoreAllMocks()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError')
    })
    guardarOuManter({ ...registro, parouEm: 5 })
    render(<Assistir videoId={ID} busca="" Player={PlayerFalso} />)
    expect(screen.getByRole('button', { name: 'Salvar momento' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Abrir painéis em outra janela' })).toBeNull()
    esquecerDaAba(ID)
  })

  it('em "No final" continua dando para juntar', () => {
    abrirVideo()
    abrirPaineis()
    fireEvent.click(screen.getByRole('button', { name: 'No final' }))
    expect(screen.getByRole('button', { name: 'Juntar os painéis' })).toBeTruthy()
  })

  it('a janela do vídeo se despede ao sair', () => {
    const { open } = abrirVideo()
    abrirPaineis()
    const minha = abrirCanal(ID, sessaoDe(open))
    const adeus = vi.fn()
    minha.aoAdeus(adeus)
    act(() => void window.dispatchEvent(new Event('pagehide')))
    expect(adeus).toHaveBeenCalled()
  })

  const abrirJanela = () => {
    guardar()
    const video = abrirCanal(ID)
    let versao = 'a'
    const estado = (): Estado => ({ t: inicio(fv) + 1, nivel: 'curioso', fixadaId: null, tocando: true, aoVivo: true, aula: versao })
    video.aoComando((c) => c.tipo === 'ola' && video.publicar(estado()))
    window.history.replaceState(null, '', `/paineis/${ID}`)
    render(<App />)
    return { video, publicar: (nova = versao) => ((versao = nova), act(() => video.publicar(estado()))) }
  }

  it('mostra em que ponto do vídeo está', () => {
    abrirJanela().publicar()
    expect(document.querySelector('.acompanhando')?.textContent).toBe(`${emMinutos(inicio(fv) + 1)} · Acompanhando o vídeo na outra tela`)
  })

  it('"Juntar os painéis" fecha a própria janela', () => {
    const fechar = vi.spyOn(window, 'close').mockImplementation(() => {})
    abrirJanela()
    fireEvent.click(screen.getByRole('button', { name: 'Juntar os painéis' }))
    expect(fechar).toHaveBeenCalled()
  })

  it('a despedida avisa na hora; uma aula refeita é carregada de novo', () => {
    const { video, publicar } = abrirJanela()
    const g = guardados.ler(ID)!
    const cenas = g.aula.cenas.map((c) => (c.id === fv!.id ? { ...c, titulo: { curioso: 'Título refeito', estudante: 'Título refeito' } } : c))
    guardados.salvar({ ...g, aula: { ...g.aula, cenas }, atualizadoEm: '2099-01-01T00:00:00.000Z' })
    publicar('b')
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Título refeito')
    act(() => video.despedir())
    expect(screen.getByRole('alert').textContent).toContain('A janela do vídeo foi fechada.')
  })
})

describe('a sessão e o que se lê do navegador', () => {
  const chave = `hub:sessao:${ID}`
  const abrir = () => {
    const tela = render(<Assistir videoId={ID} busca="" Player={PlayerFalso} />)
    act(() => player.aoPronto(controle))
    return tela
  }

  it('aba aberta não deixa a sessão para uma cópia; recarregar a mantém', () => {
    sessionStorage.clear()
    guardar()
    const tela = abrir()
    expect(sessionStorage.getItem(chave)).toBeNull()
    act(() => void window.dispatchEvent(new Event('pagehide')))
    const minha = sessionStorage.getItem(chave)
    expect(minha).toBeTruthy()
    tela.unmount()
    abrir()
    act(() => void window.dispatchEvent(new Event('pagehide')))
    expect(sessionStorage.getItem(chave)).toBe(minha)
  })

  it('a aula não é relida do navegador a cada desenho', () => {
    guardar()
    abrir()
    passar(500)
    const ler = vi.spyOn(Storage.prototype, 'getItem')
    // Abrir a outra janela redesenha a tela sem gravar nada.
    vi.spyOn(window, 'open').mockReturnValue({ closed: false, close: vi.fn() } as never)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir painéis em outra janela' }))
    fireEvent.click(screen.getByRole('button', { name: 'Juntar os painéis' }))
    expect(ler.mock.calls.filter(([c]) => c.includes(ID))).toEqual([])
  })
})
