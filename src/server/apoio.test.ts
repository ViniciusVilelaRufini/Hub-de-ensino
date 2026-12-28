import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Legenda } from '../shared/tipos'
import { juntarApoio } from './apoio'
import { buscarArtigos, esquecerBuscas } from './artigos'
import type { ChamarCurto } from './assuntos'

const legenda: Legenda = { videoId: 'abcdefghijk', titulo: 't', duracao: 60, idioma: 'pt', temTempos: true, falas: [{ inicio: 1, texto: 'oi' }] }
const assuntos = JSON.stringify({ assuntos: [{ pt: 'parada', en: 'cardiac arrest', area: 'historia' }] })
const demorado = (ms: number) =>
  Object.assign(
    () => new Promise((pronto) => setTimeout(() => pronto({ texto: assuntos, uso: { entrada: 1, saida: 1 } }), ms)),
    { modelo: 'x' },
  ) as unknown as ChamarCurto

const obra = JSON.stringify({
  results: [{ id: 'https://openalex.org/W1', display_name: 'Cardiac arrest', abstract_inverted_index: { resumo: [0] } }],
})

/** A OpenAlex responde o que for dado; o DOAJ nunca responde. */
function juntar(openalex: () => Response, extracao: number) {
  const pedir = vi.fn(async (url: string | URL | Request) => {
    if (String(url).includes('openalex')) return openalex()
    return new Promise<Response>(() => {})
  })
  const feito = juntarApoio(legenda, demorado(extracao), undefined, () => {}, (a, limite, _, sinal, opcoes) =>
    buscarArtigos(a, limite, pedir as unknown as typeof fetch, sinal, opcoes),
  )
  return { feito, pedir }
}

beforeEach(() => {
  esquecerBuscas()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

describe('juntarApoio', () => {
  it('vídeo sem assunto não é falha; assunto que não saiu é', async () => {
    const falhou = vi.fn()
    const legenda = { videoId: 'aaaaaaaaaaa', titulo: 'T', duracao: 10, idioma: 'pt', temTempos: true, falas: [] }
    const chamar = (texto: string) => Object.assign(async () => ({ texto, uso: { entrada: 1, saida: 1 } }), { modelo: 'm' }) as ChamarCurto
    await juntarApoio(legenda, chamar('{"assuntos":[]}'), undefined, () => {}, vi.fn(), falhou)
    expect(falhou).not.toHaveBeenCalled()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await juntarApoio(legenda, chamar('não é JSON'), undefined, () => {}, vi.fn(), falhou)
    expect(falhou).toHaveBeenCalled()
  })

  it('uma base presa não descarta o que a outra já trouxe, mesmo com os assuntos demorando', async () => {
    const { feito } = juntar(() => new Response(obra), 9000)
    await vi.advanceTimersByTimeAsync(12_100)
    expect((await feito).map((a) => a.titulo)).toEqual(['Cardiac arrest'])
  })

  it('a nova tentativa da OpenAlex só acontece se couber no que resta dos 12 s', async () => {
    const { feito, pedir } = juntar(() => new Response('', { status: 429, headers: { 'Retry-After': '3' } }), 9000)
    await vi.advanceTimersByTimeAsync(12_100)
    expect(await feito).toEqual([])
    expect(pedir.mock.calls.filter(([u]) => String(u).includes('openalex'))).toHaveLength(1)
  })
})
