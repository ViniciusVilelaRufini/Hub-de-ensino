import Anthropic, { type ClientOptions } from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
// O SDK não exporta este erro na raiz.
import { WorkloadIdentityError } from '@anthropic-ai/sdk/lib/credentials/types'
import { AulaSchema } from '../../shared/tipos'
import { FalhaIA, type ChamarIA, type ErroIA } from '../gerar'
import { INSTRUCOES, pedidoDaAula } from '../instrucoes'
import { MODELO_CLAUDE } from './modelos'
import { registrarFalha } from './registro'

type CriarCliente = (opcoes: ClientOptions) => Pick<Anthropic, 'beta' | 'models'>

const criarCliente: CriarCliente = (opcoes) => new Anthropic(opcoes)

/**
 * Sem log, para `ANTHROPIC_LOG` não registrar a legenda. Com chave salva, o endereço é o oficial,
 * para uma variável de ambiente não a mandar a outro lugar.
 */
const opcoesDoCliente = (chave: string | null): ClientOptions =>
  chave === null ? { logLevel: 'off' } : { apiKey: chave, baseURL: 'https://api.anthropic.com', logLevel: 'off' }

/** Confere o acesso sem gerar texto (e sem custo). */
export async function testarClaude(chave: string | null, criar: CriarCliente = criarCliente): Promise<void> {
  try {
    const cliente = criar(opcoesDoCliente(chave))
    await cliente.models.list({ limit: 1 }, { timeout: 10_000, maxRetries: 0 })
  } catch (erro) {
    registrar(erro)
    throw new FalhaIA(tipoDoErro(erro))
  }
}

/** `chave` nula: o SDK procura a credencial deste computador (login do Console ou ambiente). */
export const chamarClaude =
  (chave: string | null, criar: CriarCliente = criarCliente): ChamarIA =>
  async (l, aoReceber, correcao, sinal) => {
    /** O uso já informado, para não sumir se o fluxo falhar no meio. */
    let parcial: UsoDoClaude | undefined
    try {
      const cliente = criar(opcoesDoCliente(chave))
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
      fluxo.on('streamEvent', (_, snapshot) => {
        parcial = snapshot.usage
      })
      const mensagem = await fluxo.finalMessage()

      // Na troca de modelo, o segundo continua o texto do primeiro e a tentativa recusada também é cobrada.
      const texto = mensagem.content.map((bloco) => (bloco.type === 'text' ? bloco.text : '')).join('')
      return { stopReason: mensagem.stop_reason, texto, uso: usoDe(mensagem.usage) }
    } catch (erro) {
      registrar(erro)
      throw new FalhaIA(tipoDoErro(erro), parcial && usoDe(parcial))
    }
  }

type Parcela = {
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens?: number | null
  cache_read_input_tokens?: number | null
}
type UsoDoClaude = Parcela & { iterations?: Parcela[] | null }

function usoDe(total: UsoDoClaude) {
  const uso = { entrada: 0, saida: 0 }
  for (const u of total.iterations?.length ? total.iterations : [total]) {
    uso.entrada += u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0)
    uso.saida += u.output_tokens
  }
  return uso
}

function registrar(erro: unknown): void {
  const api = erro instanceof Anthropic.APIError ? erro : undefined
  const login = erro instanceof WorkloadIdentityError ? erro : undefined
  registrarFalha('Claude', erro instanceof Error ? erro.constructor.name : typeof erro, {
    status: api?.status ?? login?.statusCode,
    tipo: api?.type,
    pedido: api?.requestID ?? login?.requestId,
  })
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
  // Sem credencial, ou com o login vencido, o SDK falha antes de falar com a API.
  if (!(erro instanceof Anthropic.AnthropicError)) return 'indisponivel'
  if (/reach token endpoint/i.test(erro.message)) return 'indisponivel'
  if (erro instanceof WorkloadIdentityError) {
    if (erro.statusCode === 429) return 'limite'
    return (erro.statusCode ?? 0) >= 500 ? 'indisponivel' : 'sem-acesso'
  }
  if (erro instanceof Anthropic.CredentialsError) return 'sem-acesso'
  return /authentication|credential|oauth|profile/i.test(erro.message) ? 'sem-acesso' : 'indisponivel'
}
