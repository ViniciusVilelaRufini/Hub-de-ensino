// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../../shared/exemplos'
import { App } from '../App'
import { abrirCanal, type Comando, type Estado } from '../canal'
import { CanalFalso } from '../canalFalso'
import { guardados } from '../guardados'
import type { PropsDoPlayer } from '../partes/Player'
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
    const paineis = abrirCanal(ID)
    const estados: Estado[] = []
    paineis.aoEstado((e) => estados.push(e))
    fireEvent.click(screen.getByRole('button', { name: 'Abrir painéis em outra janela' }))
    return { open, paineis, estados, comandar: (c: Comando) => act(() => paineis.comandar(c)) }
  }
  const janela = () => ({ closed: false, close: vi.fn(function (this: { closed: boolean }) { this.closed = true }) })
  const painel = () => screen.queryByRole('complementary', { name: 'Painéis' })

  it('tira os painéis do lado e publica o estado, mesmo pausada', () => {
    const { open, estados } = abrir(janela())
    expect(open).toHaveBeenCalledWith(`/paineis/${ID}`, `hub-paineis-${ID}`, expect.any(String))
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
    const estado: Estado = { t: inicio(fv) + 1, nivel: 'curioso', fixadaId: null, tocando: true, aoVivo: true }
    video.aoComando((c) => {
      comandos.push(c)
      if (c.tipo === 'ola') video.publicar(estado)
    })
    const gravar = vi.spyOn(Storage.prototype, 'setItem')
    window.history.replaceState(null, '', `/paineis/${ID}`)
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
    return { comandos, gravar, publicar: (m: Partial<Estado>) => act(() => video.publicar({ ...estado, ...m })) }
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

  it('nível, Fixar e juntar são pedidos à janela do vídeo', () => {
    const { comandos } = abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Estudante' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fixar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Juntar de volta' }))
    expect(comandos).toEqual(expect.arrayContaining([{ tipo: 'nivel', nivel: 'estudante' }, { tipo: 'fixar', cenaId: fv!.id }, { tipo: 'juntar' }]))
  })

  it('3 segundos sem estado: a janela do vídeo foi fechada; se voltar, continua', () => {
    const { publicar } = abrir()
    passar(2500)
    expect(screen.queryByText(/foi fechada/)).toBeNull()
    passar(1000)
    expect(screen.getByRole('alert').textContent).toContain('A janela do vídeo foi fechada.')
    expect(screen.getByRole('link', { name: 'Abrir o vídeo aqui' })).toBeTruthy()
    publicar({})
    expect(screen.queryByText(/foi fechada/)).toBeNull()
  })
})
