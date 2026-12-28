import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { AulaSchema } from '../../shared/tipos'
import { FalhaIA, type ChamarIA, type ErroIA } from '../gerar'
import { INSTRUCOES, pedidoDaAula } from '../instrucoes'
import { MODELO_CLAUDE } from './modelos'

type CriarCliente = (opcoes?: { apiKey: string }) => Pick<Anthropic, 'beta' | 'models'>

const criarCliente: CriarCliente = (...opcoes) => new Anthropic(...opcoes)

/** Confere o acesso sem gerar texto (e sem custo). */
export async function testarClaude(chave: string | null, criar: CriarCliente = criarCliente): Promise<void> {
  try {
    const cliente = chave === null ? criar() : criar({ apiKey: chave })
    await cliente.models.list({ limit: 1 }, { timeout: 10_000, maxRetries: 0 })
  } catch (erro) {
    throw new FalhaIA(tipoDoErro(erro))
  }
}

/** `chave` nula: o SDK procura a credencial deste computador (login do Console ou ambiente). */
export const chamarClaude =
  (chave: string | null, criar: CriarCliente = criarCliente): ChamarIA =>
  async (l, aoReceber, correcao, sinal) => {
    try {
      const cliente = chave === null ? criar() : criar({ apiKey: chave })
      // Sem o `parse` do SDK: ele interpretaria o texto antes de conferirmos o `stop_reason`.
      const { type, schema } = zodOutputFormat(AulaSchema)
      const fluxo = cliente.beta.messages.stream(
        {
          model: MODELO_CLAUDE,
          max_tokens: 64000,
          thinking: { type: 'adaptive' },
          output_config: { effort: 'high', format: { type, schema } },
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          system: INSTRUCOES,
          messages: [{ role: 'user', content: pedidoDaAula(l, correcao) }],
        },
        { signal: sinal },
      )
      fluxo.on('text', (trecho) => aoReceber(trecho))
      const mensagem = await fluxo.finalMessage()

      // Na troca de modelo, o segundo continua o texto do primeiro e a tentativa recusada também é cobrada.
      const texto = mensagem.content.map((bloco) => (bloco.type === 'text' ? bloco.text : '')).join('')
      const uso = { entrada: 0, saida: 0 }
      for (const u of mensagem.usage.iterations?.length ? mensagem.usage.iterations : [mensagem.usage]) {
        uso.entrada += u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0)
        uso.saida += u.output_tokens
      }
      return { stopReason: mensagem.stop_reason, texto, uso }
    } catch (erro) {
      // Só o tipo: os erros do SDK podem carregar cabeçalhos.
      console.warn(`Falha da IA (Claude): ${erro instanceof Error ? erro.constructor.name : typeof erro}`)
      throw new FalhaIA(tipoDoErro(erro))
    }
  }

function tipoDoErro(erro: unknown): ErroIA {
  if (erro instanceof Anthropic.APIError) {
    if (erro.status === 402 || erro.type === 'billing_error' || /credit balance is too low/i.test(erro.message))
      return 'sem-credito'
    if (erro.status === 401 || erro.status === 403 || erro.type === 'authentication_error' || erro.type === 'permission_error')
      return 'sem-acesso'
    if (erro.status === 429 || erro.type === 'rate_limit_error') return 'limite'
    return 'indisponivel'
  }
  // O cliente sem credencial falha antes de falar com a API.
  if (erro instanceof Anthropic.AnthropicError && /authentication|credential/i.test(erro.message)) return 'sem-acesso'
  return 'indisponivel'
}
