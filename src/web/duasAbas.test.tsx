// @vitest-environment jsdom
// Duas abas e armazenamento cheio: nada mais novo se perde, e o que foi apagado não volta.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../shared/exemplos'
import { App } from './App'
import { aulaEmMemoria, esquecerDaAba, guardarOuManter } from './aulasDaAba'
import { guardados, type Guardado, type Momento } from './guardados'
import { aplicar } from './juntar'
import { memoria } from './memoria'
import { registroPronto } from './registroPronto'

const ID = 'ttttttttttt'
const [pergunta] = aulaParada.perguntas
const nova = { ...aulaParada, cenas: aulaParada.cenas.map((c) => ({ ...c, id: `n-${c.id}` })) }
const momento = (id: string, cenaId: string | null): Momento => ({ id, t: 140, cenaId, nota: '', criadoEm: '2026-12-28T10:00:00.000Z' })
const registro = (mudancas: Partial<Guardado> = {}): Guardado => ({
  legenda: { videoId: ID, titulo: 'Parada', duracao: 522, idioma: 'pt', temTempos: true, falas: [] },
  aula: aulaParada,
  nivel: 'curioso',
  momento: 'ao-vivo',
  parouEm: 100,
  terminou: false,
  respostas: {},
  momentos: [],
  provedor: 'claude',
  atualizadoEm: '2026-12-28T10:00:00.000Z',
  ...mudancas,
})
const DEPOIS = '2099-01-01T00:00:00.000Z'
const cheio = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('cheio', 'QuotaExceededError')
  })
const liberar = () => vi.mocked(Storage.prototype.setItem).mockRestore()
const sair = () => act(() => void window.dispatchEvent(new Event('pagehide')))
const salvo = () => guardados.ler(ID)!

beforeEach(() => {
  localStorage.clear()
  esquecerDaAba(ID)
  vi.stubGlobal('fetch', () => new Promise<Response>(() => {}))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function revisao(mudancas: Partial<Guardado> = {}) {
  guardados.salvar(registro(mudancas))
  window.history.replaceState(null, '', `/revisao/${ID}`)
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
const clicar = (nome: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nome }))
const estudante = () => clicar('Estudante')

describe('depois de uma gravação que falhou', () => {
  it('parte do que a outra aba guardou e aplica só o que mudou nesta', () => {
    revisao()
    cheio()
    estudante()
    liberar()
    guardados.salvar(registro({ parouEm: 300, momentos: [momento('outra', 'fv')], atualizadoEm: DEPOIS }))
    sair()
    expect(salvo()).toMatchObject({ nivel: 'estudante', parouEm: 300, momentos: [{ id: 'outra' }] })
    expect(aulaEmMemoria(ID)).toBeNull()
  })

  it('quem lê o registro da aba também vê o mais novo do navegador', () => {
    guardados.salvar(registro())
    cheio()
    guardarOuManter(registro({ nivel: 'estudante', atualizadoEm: '2026-12-28T11:00:00.000Z' }))
    liberar()
    expect(aulaEmMemoria(ID)).toMatchObject({ nivel: 'estudante', parouEm: 100 })
    guardados.salvar(registro({ parouEm: 300, atualizadoEm: DEPOIS }))
    expect(aulaEmMemoria(ID)).toMatchObject({ nivel: 'estudante', parouEm: 300 })
  })

  it('sem mudança nova, não regrava a cada 5 segundos', () => {
    vi.useFakeTimers()
    revisao()
    cheio()
    estudante()
    const antes = aulaEmMemoria(ID)!.atualizadoEm
    act(() => void vi.advanceTimersByTime(20_000))
    expect(aulaEmMemoria(ID)!.atualizadoEm).toBe(antes)
    liberar()
    act(() => void vi.advanceTimersByTime(5000))
    expect(salvo()).toMatchObject({ nivel: 'estudante', atualizadoEm: antes })
  })
})

describe('vídeo apagado em outra aba', () => {
  it('não é recriado, e a pessoa fica sabendo; os cartões também não voltam', () => {
    revisao()
    guardados.remover(ID)
    memoria.removerVideo(ID)
    estudante()
    sair()
    cleanup()
    expect(guardados.ler(ID)).toBeNull()
    expect(memoria.listar()).toEqual([])
  })

  it('a tela avisa', () => {
    revisao()
    guardados.remover(ID)
    estudante()
    expect(screen.getByRole('alert').textContent).toMatch(/removido em outra aba/)
  })

  it('a aula pronta que nunca foi guardada continua sendo guardada', () => {
    const id = registroPronto().legenda.videoId
    window.history.replaceState(null, '', `/revisao/${id}`)
    render(<App />)
    estudante()
    expect(guardados.ler(id)?.nivel).toBe('estudante')
  })
})

describe('aba parada na aula antiga', () => {
  it('as respostas dela não entram na aula nova', () => {
    revisao({ nivel: 'estudante' })
    guardados.salvar(registro({ aula: nova, atualizadoEm: DEPOIS }))
    clicar(new RegExp(pergunta!.opcoes[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    sair()
    expect(salvo().respostas).toEqual({})
    expect(salvo().aula.cenas[0]!.id).toBe(nova.cenas[0]!.id)
  })

  it('o momento dela ganha a cena da aula nova', () => {
    revisao({ momentos: [momento('meu', 'fv')] })
    guardados.salvar(registro({ aula: nova, momentos: [momento('meu', 'n-fv')], atualizadoEm: DEPOIS }))
    clicar('Editar')
    fireEvent.change(screen.getByRole('textbox', { name: /Anotação/ }), { target: { value: 'nota' } })
    sair()
    expect(salvo().momentos).toMatchObject([{ id: 'meu', nota: 'nota' }])
    expect(salvo().momentos[0]!.cenaId).toMatch(/^n-/)
  })
})

describe('o que é igual', () => {
  const invertido = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(invertido) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, invertido(x)])) : v

  it('a ordem das chaves não faz a aula parecer outra', () => {
    const salvoAgora = registro({ aula: invertido(aulaParada) as typeof aulaParada })
    expect(aplicar(salvoAgora, registro(), { ...registro(), respostas: { 0: 1 } }, aulaParada).respostas).toEqual({ 0: 1 })
  })

  it('sem saber a base, o registro mais novo do mesmo vídeo e aula vence o da aba', () => {
    cheio()
    guardarOuManter(registro({ nivel: 'estudante' }))
    liberar()
    guardados.salvar(registro({ parouEm: 300, atualizadoEm: DEPOIS }))
    expect(aulaEmMemoria(ID)).toMatchObject({ parouEm: 300 })
  })
})

describe('cópia da aba de um vídeo apagado em outra', () => {
  it('não volta quando a tela é montada depois', () => {
    guardados.salvar(registro())
    cheio()
    guardarOuManter(registro({ nivel: 'estudante' }))
    liberar()
    guardados.remover(ID)
    window.history.replaceState(null, '', `/revisao/${ID}`)
    render(<App />)
    sair()
    cleanup()
    expect(guardados.ler(ID)).toBeNull()
  })
})
