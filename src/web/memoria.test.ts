// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaPronta } from '../shared/aulaPronta'
import { hojeLocal, INTERVALOS, memoria, paraHoje, responder, type EstadoCartao } from './memoria'

const c = { videoId: 'vvvvvvvvvvv', cartaoId: 'a', passo: 0, venceEm: '2026-12-30' } as const
const ID = 'vvvvvvvvvvv'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('intervalos', () => {
  it('lembrou avança um passo, até 30 dias; não lembrou volta para 1', () => {
    expect(INTERVALOS).toEqual([1, 3, 7, 14, 30])
    expect(responder(c, true, '2026-12-30')).toMatchObject({ passo: 1, venceEm: '2027-01-02' })
    expect(responder({ ...c, passo: 4 }, true, '2026-12-30')).toMatchObject({ passo: 4, venceEm: '2027-01-29' })
    expect(responder({ ...c, passo: 3 }, false, '2026-12-30')).toMatchObject({ passo: 0, venceEm: '2026-12-31' })
  })

  it('a data é a do computador', () => {
    expect(hojeLocal(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
    expect(hojeLocal(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01')
  })

  it('para hoje: só os vencidos, mais atrasados primeiro, no máximo 20', () => {
    const de = (cartaoId: string, venceEm: string): EstadoCartao => ({ ...c, cartaoId, venceEm })
    const todos = [de('hoje', '2027-01-10'), de('amanha', '2027-01-11'), de('velho', '2027-01-02')]
    expect(paraHoje(todos, '2027-01-10').map((x) => x.cartaoId)).toEqual(['velho', 'hoje'])
    const muitos = Array.from({ length: 30 }, (_, i) => de(`c${i}`, '2027-01-01'))
    expect(paraHoje(muitos, '2027-01-10')).toHaveLength(20)
    expect(paraHoje(muitos, '2027-01-10', 5)).toHaveLength(5)
  })
})

describe('cartões guardados', () => {
  const incluir = (nivel: 'curioso' | 'estudante' = 'curioso', hoje = '2026-12-30') => memoria.incluir(ID, aulaPronta, nivel, hoje)
  const ids = () => memoria.listar().map((x) => x.cartaoId).sort()

  it('cartão novo vence no dia seguinte; no Curioso não entram os de Estudante', () => {
    incluir()
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c5'])
    expect(memoria.listar()[0]).toMatchObject({ videoId: ID, passo: 0, venceEm: '2026-12-31' })
    incluir('estudante', '2027-01-05')
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4', 'c5'])
    expect(memoria.ler(ID, 'c4')!.venceEm).toBe('2027-01-06')
  })

  it('incluir duas vezes não reinicia o progresso', () => {
    incluir()
    memoria.salvar(responder(memoria.ler(ID, 'c1')!, true, '2026-12-31'))
    incluir('curioso', '2027-02-01')
    expect(memoria.ler(ID, 'c1')).toMatchObject({ passo: 1, venceEm: '2027-01-03' })
    expect(memoria.listar()).toHaveLength(4)
  })

  it('duas abas: salvar um cartão não desfaz o que a outra guardou', () => {
    incluir()
    const um = memoria.ler(ID, 'c1')!
    const dois = memoria.ler(ID, 'c2')!
    memoria.salvar(responder(um, true, '2026-12-31'))
    memoria.salvar(responder(dois, true, '2026-12-31'))
    expect(memoria.ler(ID, 'c1')!.passo).toBe(1)
    expect(memoria.ler(ID, 'c2')!.passo).toBe(1)
  })

  it('remover o vídeo remove os cartões dele, e só dele', () => {
    incluir()
    memoria.incluir('wwwwwwwwwww', aulaPronta, 'curioso', '2026-12-30')
    memoria.removerVideo(ID)
    expect(new Set(memoria.listar().map((x) => x.videoId))).toEqual(new Set(['wwwwwwwwwww']))
  })

  it('registro ilegível não derruba e é copiado antes de ser trocado', () => {
    localStorage.setItem(`hub:cartoes:v1:${ID}`, '{lixo')
    expect(memoria.listar()).toEqual([])
    expect(incluir()).toBe(true)
    const copia = Object.keys(localStorage).find((k) => k.startsWith(`hub:copia:v1:${ID}:cartoes:`))!
    expect(localStorage.getItem(copia)).toBe('{lixo')
    expect(memoria.listar()).toHaveLength(4)
  })

  it('armazenamento cheio devolve falso, sem derrubar', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError')
    })
    expect(incluir()).toBe(false)
    expect(memoria.salvar(c)).toBe(false)
    expect(memoria.listar()).toEqual([])
  })
})
