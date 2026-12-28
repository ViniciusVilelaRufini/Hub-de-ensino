import OpenAI from 'openai'
import { zodTextFormat } from 'openai/helpers/zod'
import { AulaSchema } from '../../shared/tipos'
import { FalhaIA, type ChamarIA, type ErroIA, type Uso } from '../gerar'
import { INSTRUCOES, pedidoDaAula } from '../instrucoes'
import { MODELO_OPENAI } from './modelos'

export type OpcoesOpenAI = {
  modelo?: string
  /** `null` não envia o limite (o login do ChatGPT não o aceita). */
  limiteDeSaida?: number | null
}

type CriarCliente = (opcoes: { apiKey: string }) => Pick<OpenAI, 'responses' | 'models'>

const criarCliente: CriarCliente = (opcoes) => new OpenAI(opcoes)

/** O formato da aula sem o interpretador do SDK: quem confere a resposta é `gerarAula`. */
export function formatoDaAula() {
  const { type, name, strict, schema } = zodTextFormat(AulaSchema, 'aula')
  return { type, name, strict, schema }
}

/** Confere o acesso sem gerar texto (e sem custo). */
export async function testarOpenAI(chave: string, criar: CriarCliente = criarCliente): Promise<void> {
  try {
    await criar({ apiKey: chave }).models.list({ timeout: 10_000, maxRetries: 0 })
  } catch (erro) {
    throw new FalhaIA(tipoDoErro(erro))
  }
}

export const chamarOpenAI =
  (chave: string, opcoes: OpcoesOpenAI = {}, criar: CriarCliente = criarCliente): ChamarIA =>
  async (l, aoReceber, correcao, sinal) => {
    const { modelo = MODELO_OPENAI, limiteDeSaida = 64000 } = opcoes
    try {
      const eventos = await criar({ apiKey: chave }).responses.create(
        {
          model: modelo,
          instructions: INSTRUCOES,
          input: pedidoDaAula(l, correcao),
          text: { format: formatoDaAula() },
          reasoning: { effort: 'high' },
          ...(limiteDeSaida === null ? {} : { max_output_tokens: limiteDeSaida }),
          store: false,
          stream: true,
        },
        { signal: sinal },
      )

      let texto = ''
      let recusou = false
      for await (const evento of eventos) {
        switch (evento.type) {
          case 'response.output_text.delta':
            texto += evento.delta
            aoReceber(evento.delta)
            break
          case 'response.refusal.delta':
          case 'response.refusal.done':
            recusou = true
            break
          case 'response.completed':
          case 'response.incomplete': {
            const fim = evento.type === 'response.completed' ? 'end_turn' : 'max_tokens'
            return { stopReason: recusou ? 'refusal' : fim, texto, uso: usoDe(evento.response.usage) }
          }
          case 'response.failed':
            throw new FalhaIA(tipoDoCodigo(evento.response.error?.code), usoDe(evento.response.usage))
          case 'error':
            throw new FalhaIA(tipoDoCodigo(evento.code))
        }
      }
      // O fluxo acabou sem dizer como: conexão cortada.
      throw new FalhaIA('indisponivel')
    } catch (erro) {
      // Só o tipo: os erros do SDK podem carregar cabeçalhos.
      console.warn(`Falha da IA (OpenAI): ${erro instanceof Error ? erro.constructor.name : typeof erro}`)
      throw erro instanceof FalhaIA ? erro : new FalhaIA(tipoDoErro(erro))
    }
  }

const usoDe = (uso?: { input_tokens: number; output_tokens: number } | null): Uso => ({
  entrada: uso?.input_tokens ?? 0,
  saida: uso?.output_tokens ?? 0,
})

function tipoDoCodigo(codigo: string | null | undefined): ErroIA {
  if (codigo === 'insufficient_quota') return 'sem-credito'
  if (codigo === 'rate_limit_exceeded') return 'limite'
  return 'indisponivel'
}

function tipoDoErro(erro: unknown): ErroIA {
  if (!(erro instanceof OpenAI.APIError)) return 'indisponivel'
  if (erro.status === 401 || erro.status === 403) return 'sem-acesso'
  if (erro.code === 'insufficient_quota') return 'sem-credito'
  if (erro.status === 429) return 'limite'
  return tipoDoCodigo(erro.code)
}
