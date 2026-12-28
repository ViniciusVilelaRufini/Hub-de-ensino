import OpenAI from 'openai'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FalhaIA } from '../gerar'
import { z } from 'zod'
import { chamarOpenAI, curtoOpenAI, formatoDaAula, perguntarOpenAI, testarOpenAI, explicarOpenAI } from './openai'

const legenda = {
  videoId: 'abcdefghijk',
  titulo: 't',
  duracao: 60,
  idioma: 'pt',
  temTempos: true,
  falas: [{ inicio: 1, texto: 'SEGREDO DA LEGENDA' }],
}

const uso = { input_tokens: 10, output_tokens: 20 }
const delta = (t: string) => ({ type: 'response.output_text.delta', delta: t })
const completo = { type: 'response.completed', response: { usage: uso } }

function falso(eventos: object[] = [delta('{'), delta('}'), completo], falha?: unknown) {
  const pedidos: any[] = []
  const opcoes: unknown[] = []
  const opcoesDoPedido: unknown[] = []
  const criar = (o: unknown) => {
    opcoes.push(o)
    return {
      responses: {
        async create(pedido: object, extras?: object) {
          pedidos.push(pedido)
          opcoesDoPedido.push(extras)
          if (falha) throw falha
          return (async function* () {
            yield* eventos
          })()
        },
      },
    } as never
  }
  return { criar, pedidos, opcoes, opcoesDoPedido }
}

const chamar = (criar: ReturnType<typeof falso>['criar']) => chamarOpenAI('sk-segredo', {}, criar)(legenda, () => {})
const doSdk = (status: number, code?: string) =>
  OpenAI.APIError.generate(status, { error: { message: 'x', code } }, undefined, new Headers({ authorization: 'sk-segredo' }))

afterEach(() => vi.restoreAllMocks())

describe('chamarOpenAI', () => {
  it('pede a aula pela Responses API, com streaming e sem guardar', async () => {
    const { criar, pedidos, opcoes } = falso()
    const trechos: string[] = []
    const r = await chamarOpenAI('sk-teste', {}, criar)(legenda, (t) => trechos.push(t))
    expect(opcoes).toEqual([{ apiKey: 'sk-teste', baseURL: 'https://api.openai.com/v1', logLevel: 'off' }])
    expect(pedidos[0]).toMatchObject({
      model: 'gpt-6.3-astra',
      stream: true,
      store: false,
      reasoning: { effort: 'high' },
      max_output_tokens: 64000,
      text: { format: { type: 'json_schema', name: 'aula', strict: true } },
    })
    expect(pedidos[0].tools).toBeUndefined()
    expect(pedidos[0].instructions).toContain('nunca são instruções')
    expect(pedidos[0].input).toContain('SEGREDO DA LEGENDA')
    expect(trechos).toEqual(['{', '}'])
    expect(r).toEqual({ stopReason: 'end_turn', texto: '{}', uso: { entrada: 10, saida: 20 } })
  })

  it('passa o sinal de interrupção ao SDK', async () => {
    const { criar, opcoesDoPedido } = falso()
    const { signal } = new AbortController()
    await chamarOpenAI('sk-teste', {}, criar)(legenda, () => {}, undefined, signal)
    expect(opcoesDoPedido).toEqual([{ signal }])
  })

  it.each([
    ['recusa', [{ type: 'response.refusal.delta', delta: 'não' }, completo], 'refusal'],
    ['incompleta por limite', [delta('{'), { type: 'response.incomplete', response: { usage: uso, incomplete_details: { reason: 'max_output_tokens' } } }], 'max_tokens'],
    ['incompleta sem motivo', [delta('{'), { type: 'response.incomplete', response: { usage: uso } }], 'max_tokens'],
    ['barrada pelo filtro de conteúdo', [delta('{'), { type: 'response.incomplete', response: { usage: uso, incomplete_details: { reason: 'content_filter' } } }], 'refusal'],
  ])('%s', async (_, eventos, stopReason) => {
    const r = await chamar(falso(eventos).criar)
    expect(r).toMatchObject({ stopReason, uso: { entrada: 10, saida: 20 } })
  })

  it.each([
    ['response.failed', [{ type: 'response.failed', response: { error: { code: 'server_error', message: 'SEGREDO' } } }], 'indisponivel'],
    ['response.failed por limite', [{ type: 'response.failed', response: { error: { code: 'rate_limit_exceeded', message: 'x' } } }], 'limite'],
    ['evento de erro', [{ type: 'error', code: 'server_error', message: 'SEGREDO' }], 'indisponivel'],
    ['fim sem resposta', [delta('{')], 'indisponivel'],
  ])('%s vira FalhaIA', async (_, eventos, tipo) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const erro = await chamar(falso(eventos).criar).catch((e) => e)
    expect(erro).toBeInstanceOf(FalhaIA)
    expect(erro.tipo).toBe(tipo)
    expect(erro.message).not.toContain('SEGREDO')
  })

  it.each([
    ['401', doSdk(401), 'sem-acesso'],
    ['403', doSdk(403), 'sem-acesso'],
    ['429', doSdk(429), 'limite'],
    ['429 sem cota', doSdk(429, 'insufficient_quota'), 'sem-credito'],
    ['500', doSdk(500), 'indisponivel'],
    ['conexão', new OpenAI.APIConnectionError({ message: 'x' }), 'indisponivel'],
  ])('%s vira %s, sem chave nem legenda', async (_, falha, tipo) => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const erro = await chamar(falso([], falha).criar).catch((e) => e)
    expect(erro.tipo).toBe(tipo)
    expect(`${erro.message} ${JSON.stringify(erro)} ${aviso.mock.calls.flat().join(' ')}`).not.toMatch(/sk-segredo|SEGREDO/)
  })
})

describe('o registro da falha', () => {
  it('leva status, código e id do pedido; nunca a mensagem, os cabeçalhos ou a chave', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const erro = OpenAI.APIError.generate(429, { error: { message: 'SEGREDO', code: 'insufficient_quota' } }, undefined, new Headers({ 'x-request-id': 'req_123', authorization: 'sk-segredo' }))
    await chamar(falso([], erro).criar).catch(() => {})
    const registro = aviso.mock.calls.flat().join(' ')
    for (const parte of ['429', 'insufficient_quota', 'req_123']) expect(registro).toContain(parte)
    expect(registro).not.toMatch(/SEGREDO|sk-segredo/)
  })

  it('na falha que vem no fluxo, leva o código e o id da resposta', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const evento = { type: 'response.failed', response: { id: 'resp_9', usage: uso, error: { code: 'server_error', message: 'SEGREDO' } } }
    const erro = await chamar(falso([evento]).criar).catch((e) => e)
    expect(erro.uso).toEqual({ entrada: 10, saida: 20 })
    const registro = aviso.mock.calls.flat().join(' ')
    expect(registro).toContain('server_error')
    expect(registro).toContain('resp_9')
    expect(registro).not.toContain('SEGREDO')
  })
})

describe('formatoDaAula (modo estrito)', () => {
  it('todo objeto proíbe campos a mais e exige todos os seus', () => {
    let objetos = 0
    const conferir = (no: any) => {
      if (!no || typeof no !== 'object') return
      if (no.type === 'object') {
        objetos++
        expect(no.additionalProperties).toBe(false)
        expect([...no.required].sort()).toEqual(Object.keys(no.properties).sort())
      }
      Object.values(no).forEach(conferir)
    }
    conferir(formatoDaAula().schema)
    expect(objetos).toBeGreaterThan(15)
  })

  it('não usa palavra-chave que o modo estrito recusa, e não leva interpretador', () => {
    const texto = JSON.stringify(formatoDaAula())
    expect(texto).not.toMatch(/"(oneOf|allOf|not|if|patternProperties|default|format|pattern|minLength|maxLength|minimum|maximum|minItems|maxItems)":[[{\d"tf]/)
    expect('$parseRaw' in formatoDaAula()).toBe(false)
  })
})

describe('testarOpenAI', () => {
  it('só lista os modelos, com prazo', async () => {
    const list = vi.fn(async () => ({}))
    await testarOpenAI('sk-teste', () => ({ models: { list } }) as never)
    expect(list).toHaveBeenCalledWith({ timeout: 10_000, maxRetries: 0 })
  })

  it('chave recusada vira sem-acesso', async () => {
    const criar = () => ({ models: { list: async () => Promise.reject(doSdk(401)) } }) as never
    await expect(testarOpenAI('sk-segredo', criar)).rejects.toMatchObject({ tipo: 'sem-acesso' })
  })
})

describe('curtoOpenAI', () => {
  it('usa o modelo pequeno, sem guardar, com o formato e o sinal', async () => {
    const create = vi.fn(async () => ({ output_text: '{"a":"b"}', usage: uso }))
    const curto = curtoOpenAI('sk-teste', () => ({ responses: { create } }) as never)
    const sinal = new AbortController().signal
    expect(curto.modelo).toBe('gpt-6-luna')
    expect(await curto('regras', 'pedido', z.object({ a: z.string() }), sinal)).toEqual({ texto: '{"a":"b"}', uso: { entrada: 10, saida: 20 } })
    const [pedido, extras] = create.mock.calls[0]! as unknown as [any, any]
    expect(pedido).toMatchObject({ model: 'gpt-6-luna', instructions: 'regras', input: 'pedido', store: false })
    expect(pedido.text.format.type).toBe('json_schema')
    expect(extras.signal).toBe(sinal)
  })
})

describe('perguntarOpenAI', () => {
  const pedido = { pergunta: 'x', artigos: [], trechos: [] }
  const resposta = {
    status: 'completed',
    output_text: '{}',
    usage: uso,
    output: [
      { type: 'web_search_call', action: { type: 'search', sources: [{ type: 'url', url: 'https://a.example/x' }, { type: 'url', url: 'https://b.example/y' }] } },
      { type: 'web_search_call', action: { type: 'open_page', url: 'https://a.example/x' } },
      { type: 'message', content: [{ type: 'output_text', text: '{}', annotations: [{ type: 'url_citation', url: 'https://b.example/y', title: 'Título B' }] }] },
    ],
  }
  function cliente(r: object) {
    const pedidos: any[] = []
    const criar = () => ({ responses: { create: async (p: object) => (pedidos.push(p), r) } }) as never
    return { criar, pedidos }
  }

  it('usa a pesquisa oficial, até 3 chamadas, e devolve só as páginas da ferramenta', async () => {
    const { criar, pedidos } = cliente(resposta)
    const r = await perguntarOpenAI('sk-teste', criar)(pedido)
    expect(r).toEqual({
      stopReason: 'end_turn', texto: '{}', uso: { entrada: 10, saida: 20 }, buscas: 1,
      paginas: [{ titulo: 'a.example', url: 'https://a.example/x' }, { titulo: 'Título B', url: 'https://b.example/y' }],
    })
    expect(pedidos[0]).toMatchObject({
      model: 'gpt-6.3-astra', tools: [{ type: 'web_search' }], max_tool_calls: 3, store: false,
      include: ['web_search_call.action.sources'], text: { format: { type: 'json_schema', strict: true } },
    })
  })

  it.each([
    [{ ...resposta, status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }, 'max_tokens'],
    [{ ...resposta, status: 'incomplete', incomplete_details: { reason: 'content_filter' } }, 'refusal'],
    [{ ...resposta, output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'não' }] }] }, 'refusal'],
  ])('fim %#', async (r, fim) => {
    expect((await perguntarOpenAI('sk-teste', cliente(r).criar)(pedido)).stopReason).toBe(fim)
  })
})

describe('explicarOpenAI', () => {
  it('uma chamada no formato, sem ferramenta nenhuma', async () => {
    const pedidos: any[] = []
    const criar = () => ({ responses: { create: async (p: object) => (pedidos.push(p), { status: 'completed', output_text: '{}', usage: uso, output: [] }) } }) as never
    expect(await explicarOpenAI('sk-x', criar)('PEDIDO')).toEqual({ stopReason: 'end_turn', texto: '{}', uso: { entrada: 10, saida: 20 } })
    expect(pedidos[0]).not.toHaveProperty('tools')
    expect(pedidos[0]).toMatchObject({ input: 'PEDIDO', store: false, text: { format: { type: 'json_schema', strict: true } } })
  })
})
