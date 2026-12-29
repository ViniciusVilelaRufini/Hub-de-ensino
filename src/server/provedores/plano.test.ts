// O que o uso pelo plano ChatGPT exige dos pedidos à Responses API.
import { describe, expect, it } from 'vitest'
import { clienteDoPlano, curtoOpenAI, explicarOpenAI, perguntarOpenAI } from './openai'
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
    ['subscription_sharing_user_not_eligible', 'sem-acesso'],
  ])('%s vira %s', async (code, tipo) => {
    const { criar } = falso([{ type: 'response.failed', response: { ...final, status: 'failed', error: { code }, output: [] } }])
    await expect(explicarOpenAI('t', criar)('pedido')).rejects.toMatchObject({ tipo })
  })

  it('fluxo cortado não é sucesso', async () => {
    const { criar } = falso([{ type: 'response.output_text.delta', delta: 'x' }])
    await expect(explicarOpenAI('t', criar)('pedido')).rejects.toMatchObject({ tipo: 'indisponivel' })
  })
})
