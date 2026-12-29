// Uma chamada cortada no meio: o custo que se sabe é só um piso, e o log diz o que dá para recuperar.
import Anthropic from '@anthropic-ai/sdk'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../shared/exemplos'
import { criarAcervo } from './acervo'
import { gerarAula, type ChamarIA, FalhaIA } from './gerar'
import { chamarClaude } from './provedores/claude'
import { chamarOpenAI } from './provedores/openai'
import { registrarFalha } from './provedores/registro'
import { responder } from './responder'

const legenda = { videoId: 'abcdefghijk', titulo: 't', duracao: 480, idioma: 'pt', temTempos: true, falas: [{ inicio: 1, texto: 'SEGREDO DA LEGENDA' }] }
const nada = () => {}

afterEach(() => vi.restoreAllMocks())

const claudeCortado = (parcial: object | undefined) =>
  chamarClaude('sk-ant-segredo', (() => {
    const ouvintes: Record<string, (...a: unknown[]) => void> = {}
    return {
      beta: {
        messages: {
          stream: () => ({
            request_id: 'req_abc123',
            on: (e: string, f: (...a: unknown[]) => void) => void (ouvintes[e] = f),
            finalMessage: async () => {
              if (parcial) ouvintes.streamEvent?.({}, { usage: parcial })
              throw new Anthropic.APIConnectionError({ message: 'SEGREDO', cause: Object.assign(new Error('x'), { code: 'ECONNRESET' }) })
            },
          }),
        },
      },
    }
  }) as never)

describe('corte no meio do fluxo', () => {
  it('o Claude marca o uso parcial como um piso e registra hora, tipo, causa e id do pedido', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(nada)
    const erro = await claudeCortado({ input_tokens: 9000, output_tokens: 3 })(legenda, nada, undefined, undefined, [], []).catch((e: unknown) => e)
    expect(erro).toMatchObject({ tipo: 'indisponivel', uso: { entrada: 9000, saida: 3 }, cortada: true })
    const linha = String(log.mock.calls[0]![0])
    expect(linha).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/)
    for (const parte of ['APIConnectionError', 'pedido=req_abc123', 'causa=ECONNRESET']) expect(linha).toContain(parte)
    expect(linha).not.toMatch(/SEGREDO|sk-ant/)
  })

  it('sem nada recebido, não há piso a informar', async () => {
    vi.spyOn(console, 'warn').mockImplementation(nada)
    const erro = (await claudeCortado(undefined)(legenda, nada, undefined, undefined, [], []).catch((e: unknown) => e)) as FalhaIA
    expect(erro.cortada).toBe(false)
  })

  it('a OpenAI marca o fluxo que acaba sem fim e registra o id da resposta', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(nada)
    const chamar = chamarOpenAI('sk-segredo', {}, (() => ({
      responses: {
        create: async () =>
          (async function* () {
            yield { type: 'response.created', response: { id: 'resp_9' } }
            yield { type: 'response.output_text.delta', delta: 'x' }
          })(),
      },
    })) as never)
    await expect(chamar(legenda, nada, undefined, undefined, [], [])).rejects.toMatchObject({ cortada: true })
    expect(String(log.mock.calls[0]![0])).toContain('resposta=resp_9')
  })

  it('a hora vai em toda linha do registro', () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(nada)
    registrarFalha('Claude', 'Erro')
    expect(String(log.mock.calls[0]![0])).toMatch(/^\d{4}-\d\d-\d\dT.*Falha da IA \(Claude\): Erro$/)
  })

  it('a aula que falhou assim diz "pelo menos", também no uso.jsonl', async () => {
    const pasta = await mkdtemp(join(tmpdir(), 'hub-corte-'))
    const chamar: ChamarIA = async () => {
      throw new FalhaIA('indisponivel', { entrada: 9000, saida: 3 }, undefined, true)
    }
    const r = await gerarAula(legenda, nada, chamar, undefined, undefined, { acervo: criarAcervo(pasta, 'v1'), provedor: 'claude' })
    expect(r).toMatchObject({ ok: false, peloMenos: true })
    expect(JSON.parse(await readFile(join(pasta, 'uso.jsonl'), 'utf8'))).toMatchObject({ ok: false, peloMenos: true })
    await rm(pasta, { recursive: true, force: true })
  })

  it('a dúvida que falhou assim também', async () => {
    const usos: unknown[] = []
    const acervo = { buscar: async () => [], respostaGuardada: async () => null, registrarUso: async (u: unknown) => void usos.push(u) } as never
    const r = await responder('oi', null, {
      acervo,
      provedor: 'claude',
      buscar: async () => ({ ok: true, valor: [] }),
      perguntar: async () => {
        throw new FalhaIA('indisponivel', { entrada: 10, saida: 1 }, undefined, true)
      },
    })
    expect(r).toMatchObject({ ok: false, peloMenos: true })
    expect(usos[0]).toMatchObject({ peloMenos: true })
  })
})
