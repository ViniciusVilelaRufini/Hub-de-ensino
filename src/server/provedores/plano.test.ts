// O que o uso pelo plano ChatGPT exige dos pedidos à Responses API.
import { describe, expect, it, vi } from 'vitest'
import OpenAI from 'openai'
import { clienteDoPlano, comTokenDoPlano, curtoOpenAI, explicarOpenAI, perguntarOpenAI } from './openai'
import { z } from 'zod'

const final = {
  id: 'r1', status: 'completed', usage: { input_tokens: 1, output_tokens: 2 },
  output: [{ type: 'message', content: [{ type: 'output_text', text: '{"a":1}', annotations: [] }] }],
}
function falso(eventos: object[]) {
  const enviados: Record<string, unknown>[] = []
  const criar = () =>
    ({
      models: {},
      responses: {
        create: async (p: Record<string, unknown>) => {
          enviados.push(p)
          return (async function* () {
            yield* eventos
          })()
        },
      },
    }) as never
  return { enviados, criar: clienteDoPlano('gpt-da-conta', criar) }
}
const completo = [{ type: 'response.completed', response: final }]
const PROIBIDOS = ['max_output_tokens', 'max_tool_calls', 'temperature', 'user', 'metadata', 'previous_response_id']

describe('pedidos pelo plano', () => {
  it('store false, stream, input em lista, o modelo da conta e nenhum campo proibido', async () => {
    const { enviados, criar } = falso(completo)
    await perguntarOpenAI('t', criar)({ pergunta: 'oi', artigos: [], trechos: [] })
    await explicarOpenAI('t', criar)('pedido')
    const r = await curtoOpenAI('t', criar)('i', 'pedido', z.object({ a: z.number() }))
    expect(r.texto).toBe('{"a":1}')
    expect(enviados).toHaveLength(3)
    for (const p of enviados) {
      expect(p).toMatchObject({ model: 'gpt-da-conta', store: false, stream: true })
      expect(Array.isArray(p.input)).toBe(true)
      for (const campo of PROIBIDOS) expect(p).not.toHaveProperty(campo)
    }
  })

  it.each([
    ['subscription_sharing_usage_limit_exceeded', 'limite'],
    ['subscription_sharing_usage_unavailable', 'indisponivel'],
    ['subscription_sharing_user_not_eligible', 'plano-indisponivel'],
  ])('%s vira %s', async (code, tipo) => {
    const { criar } = falso([{ type: 'response.failed', response: { ...final, status: 'failed', error: { code }, output: [] } }])
    await expect(explicarOpenAI('t', criar)('pedido')).rejects.toMatchObject({ tipo })
  })

  it('fluxo cortado não é sucesso', async () => {
    const { criar } = falso([{ type: 'response.output_text.delta', delta: 'x' }])
    await expect(explicarOpenAI('t', criar)('pedido')).rejects.toMatchObject({ tipo: 'indisponivel' })
  })
})

describe('o transporte do plano', () => {
  const montar = (status: number[], tokens = ['A', 'B']) => {
    const usados: (string | null)[] = []
    const recusar = vi.fn()
    const token = vi.fn(async (forcar?: boolean) => (forcar ? tokens[1]! : tokens[0]!))
    const buscar = vi.fn(async (_u: unknown, o?: RequestInit) => {
      usados.push(new Headers(o?.headers).get('authorization'))
      return new Response('{"detail":"x"}', { status: status[usados.length - 1] ?? 200, headers: { 'content-type': 'application/json' } })
    })
    return { usados, recusar, token, buscar, transporte: comTokenDoPlano({ token, recusar }, buscar as never) }
  }

  it('usa o token do momento de cada pedido', async () => {
    const m = montar([200, 200])
    await m.transporte('https://api.openai.com/v1/responses', { headers: { authorization: 'Bearer velho' } })
    await m.transporte('https://api.openai.com/v1/responses', {})
    expect(m.usados).toEqual(['Bearer A', 'Bearer A'])
    expect(m.token).toHaveBeenCalledTimes(2)
  })

  it('no 401 renova uma vez e repete; recusado de novo, marca a entrada', async () => {
    const um = montar([401, 200])
    expect((await um.transporte('u', {})).status).toBe(200)
    expect(um.usados).toEqual(['Bearer A', 'Bearer B'])
    expect(um.recusar).not.toHaveBeenCalled()
    const dois = montar([401, 401])
    expect((await dois.transporte('u', {})).status).toBe(401)
    expect(dois.buscar).toHaveBeenCalledTimes(2)
    expect(dois.recusar).toHaveBeenCalledTimes(1)
  })

  it('renovação que falhou (token o mesmo, ou nenhum) não é recusa', async () => {
    for (const tokens of [['A', 'A'], ['A', null]]) {
      const m = montar([401], tokens as string[])
      expect((await m.transporte('u', {})).status).toBe(401)
      expect(m.recusar).not.toHaveBeenCalled()
    }
  })

  const comSdk = (resposta: () => Response) => {
    const buscar = vi.fn(async () => resposta())
    const criar = clienteDoPlano('m', (o) => new OpenAI({ ...o, fetch: comTokenDoPlano({ token: async () => 'A', recusar() {} }, buscar as never) }))
    return { buscar, criar }
  }
  const erro = (status: number, corpo: object) => () => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json', 'retry-after-ms': '1' } })

  it('no 429 o SDK não repete', async () => {
    const m = comSdk(erro(429, { error: { code: 'subscription_sharing_usage_limit_exceeded', message: 'x' } }))
    await expect(explicarOpenAI('t', m.criar)('p')).rejects.toMatchObject({ tipo: 'limite' })
    expect(m.buscar).toHaveBeenCalledTimes(1)
  })

  it.each([
    [{ detail: 'region' }, 'restrito'],
    [{ error: { code: 'subscription_sharing_user_not_eligible', message: 'x' } }, 'plano-indisponivel'],
  ])('403 %j vira %s', async (corpo, tipo) => {
    await expect(explicarOpenAI('t', comSdk(erro(403, corpo)).criar)('p')).rejects.toMatchObject({ tipo })
  })
})
