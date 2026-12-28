// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Player, type ControlePlayer } from './Player'

type Opcoes = {
  host: string
  videoId: string
  playerVars: Record<string, unknown>
  events: {
    onReady(): void
    onStateChange(e: { data: number }): void
    onError(e: { data: number }): void
  }
}
let criados: { opcoes: Opcoes; destroy: ReturnType<typeof vi.fn>; seekTo: ReturnType<typeof vi.fn> }[]

function apiFalsa() {
  window.YT = {
    Player: function (_: HTMLElement, opcoes: Opcoes) {
      const p = {
        opcoes,
        destroy: vi.fn(),
        seekTo: vi.fn(),
        playVideo: vi.fn(),
        pauseVideo: vi.fn(),
        getCurrentTime: () => 12,
        getDuration: () => 479,
      }
      criados.push(p)
      return p
    } as never,
  }
}

const props = () => ({ videoId: 'neP2J172XDs', inicio: 30.7, aoPronto: vi.fn(), aoEstado: vi.fn(), aoErro: vi.fn() })
const script = () => document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]')
const esperar = () => act(async () => {})

beforeEach(() => {
  criados = []
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  delete window.YT
  script()?.remove()
})

describe('Player', () => {
  it('cria o player sem cookies, com a origem do site e o ponto de começo', async () => {
    apiFalsa()
    const p = props()
    render(<Player {...p} />)
    await esperar()
    const { opcoes } = criados[0]!
    expect(opcoes.host).toBe('https://www.youtube-nocookie.com')
    expect(opcoes.videoId).toBe('neP2J172XDs')
    expect(opcoes.playerVars).toMatchObject({ playsinline: 1, rel: 0, origin: window.location.origin, start: 30 })
  })

  it('entrega o controle quando fica pronto e traduz estados e erros', async () => {
    apiFalsa()
    const p = props()
    render(<Player {...p} />)
    await esperar()
    const { opcoes, seekTo } = criados[0]!
    act(() => opcoes.events.onReady())
    const controle: ControlePlayer = p.aoPronto.mock.calls[0]![0]
    expect(controle.tempo()).toBe(12)
    expect(controle.duracao()).toBe(479)
    controle.irPara(90)
    expect(seekTo).toHaveBeenCalledWith(90, true)
    for (const data of [1, 3, 2, 0, 5]) opcoes.events.onStateChange({ data })
    expect(p.aoEstado.mock.calls.map((c) => c[0])).toEqual(['tocando', 'pausado', 'fim'])
    opcoes.events.onError({ data: 101 })
    expect(p.aoErro).toHaveBeenCalledWith(101)
  })

  it('carrega o script da API uma vez só', () => {
    render(
      <>
        <Player {...props()} />
        <Player {...props()} />
      </>,
    )
    expect(document.querySelectorAll('script[src="https://www.youtube.com/iframe_api"]')).toHaveLength(1)
  })

  it('avisa com o código 0 se o script falha, e tenta de novo na próxima vez', async () => {
    const p = props()
    const { unmount } = render(<Player {...p} />)
    await act(async () => void script()!.onerror!(new Event('error')))
    expect(p.aoErro).toHaveBeenCalledWith(0)
    expect(script()).toBeNull()
    unmount()
    render(<Player {...props()} />)
    expect(script()).toBeTruthy()
  })

  it('avisa com o código 0 se o player nunca fica pronto', async () => {
    vi.useFakeTimers()
    apiFalsa()
    const p = props()
    render(<Player {...p} />)
    await esperar()
    act(() => void vi.advanceTimersByTime(20_000))
    expect(p.aoErro).toHaveBeenCalledWith(0)
  })

  it('destrói o player ao sair', async () => {
    apiFalsa()
    const { unmount } = render(<Player {...props()} />)
    await esperar()
    unmount()
    expect(criados[0]!.destroy).toHaveBeenCalled()
  })
})
