import Anthropic, { type ClientOptions } from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
// O SDK não exporta este erro na raiz.
import { WorkloadIdentityError } from '@anthropic-ai/sdk/lib/credentials/types'
import { ArtigoExplicadoSchema } from '../../shared/tipos'
import { INSTRUCOES_DO_ARTIGO, type ExplicarIA } from '../artigo'
import { AulaPedidaSchema } from '../conferir'
import type { z } from 'zod'
import type { ChamarCurto } from '../assuntos'
import { FalhaIA, type ChamarIA, type ErroIA } from '../gerar'
import { INSTRUCOES, pedidoDaAula } from '../instrucoes'
import { INSTRUCOES_DA_RESPOSTA, MAXIMO_DE_PESQUISAS, pedidoDaResposta, RespostaPedidaSchema, type Pagina, type PerguntarIA } from '../responder'
import { MODELO_CLAUDE, MODELO_CURTO_CLAUDE } from './modelos'
import { registrarFalha } from './registro'

type CriarCliente = (opcoes: ClientOptions) => Pick<Anthropic, 'beta' | 'models'>

const criarCliente: CriarCliente = (opcoes) => new Anthropic(opcoes)

/**
 * Sem log, para `ANTHROPIC_LOG` não registrar a legenda. O endereço é sempre o oficial, para uma
 * variável de ambiente não mandar a chave nem o login a outro lugar.
 */
const opcoesDoCliente = (chave: string | null): ClientOptions => ({
  ...(chave === null ? {} : { apiKey: chave }),
  baseURL: 'https://api.anthropic.com',
  logLevel: 'off',
})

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
  async (l, aoReceber, correcao, sinal, artigos, temas) => {
    /** O uso já informado, para não sumir se o fluxo falhar no meio. */
    let parcial: UsoDoClaude | undefined
    let fluxo: { request_id?: string | null } | undefined
    try {
      const cliente = criar(opcoesDoCliente(chave))
      // Sem o `parse` do SDK: ele interpretaria o texto antes de conferirmos o `stop_reason`.
      const { type, schema } = zodOutputFormat(AulaPedidaSchema)
      const aberto = cliente.beta.messages.stream(
        {
          model: MODELO_CLAUDE,
          max_tokens: 64000,
          thinking: { type: 'adaptive' },
          output_config: { effort: 'high', format: { type, schema } },
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          system: INSTRUCOES,
          messages: [{ role: 'user', content: pedidoDaAula(l, correcao, artigos, temas) }],
        },
        { signal: sinal },
      )
      fluxo = aberto
      aberto.on('text', (trecho) => aoReceber(trecho))
      aberto.on('streamEvent', (_, snapshot) => {
        parcial = snapshot.usage
      })
      const mensagem = await aberto.finalMessage()

      // Na troca de modelo, o segundo continua o texto do primeiro e a tentativa recusada também é cobrada.
      const texto = mensagem.content.map((bloco) => (bloco.type === 'text' ? bloco.text : '')).join('')
      return { stopReason: mensagem.stop_reason, texto, uso: usoDe(mensagem.usage) }
    } catch (erro) {
      registrar(erro, { pedido: fluxo?.request_id })
      throw new FalhaIA(tipoDoErro(erro), parcial && usoDe(parcial), undefined, !!parcial)
    }
  }

/** Quantas vezes um turno pausado pelo servidor é retomado. */
const MAXIMO_DE_RETOMADAS = 4

/**
 * Responde uma dúvida com a pesquisa na internet do próprio Claude. Citações não combinam com
 * o formato pedido: as fontes vêm dos resultados da ferramenta.
 */
export const perguntarClaude =
  (chave: string | null, criar: CriarCliente = criarCliente): PerguntarIA =>
  async (pedido, sinal) => {
    const uso = { entrada: 0, saida: 0 }
    const paginas: Pagina[] = []
    let buscas = 0
    try {
      const cliente = criar(opcoesDoCliente(chave))
      const { type, schema } = zodOutputFormat(RespostaPedidaSchema)
      const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: pedidoDaResposta(pedido) }]
      for (let volta = 0; ; volta++) {
        const mensagem = await cliente.beta.messages.create(
          {
            model: MODELO_CLAUDE,
            max_tokens: 16000,
            thinking: { type: 'adaptive' },
            output_config: { effort: 'medium', format: { type, schema } },
            // A versão sem filtragem dinâmica: os resultados voltam à vista, sem execução de código.
            tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: MAXIMO_DE_PESQUISAS }],
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            system: INSTRUCOES_DA_RESPOSTA,
            messages,
          },
          { signal: sinal },
        )
        const desta = usoDe(mensagem.usage)
        uso.entrada += desta.entrada
        uso.saida += desta.saida
        buscas += mensagem.usage.server_tool_use?.web_search_requests ?? 0
        for (const bloco of mensagem.content)
          if (bloco.type === 'web_search_tool_result' && Array.isArray(bloco.content))
            paginas.push(...bloco.content.map((r) => ({ titulo: r.title, url: r.url })))
        if (mensagem.stop_reason === 'pause_turn' && volta < MAXIMO_DE_RETOMADAS) {
          messages.push({ role: 'assistant', content: mensagem.content as Anthropic.Beta.BetaContentBlockParam[] })
          continue
        }
        // Antes de uma pesquisa a IA pode escrever; o JSON é o último bloco de texto.
        const texto = mensagem.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).at(-1) ?? ''
        return { stopReason: mensagem.stop_reason, texto, uso, paginas, buscas }
      }
    } catch (erro) {
      registrar(erro)
      throw new FalhaIA(tipoDoErro(erro), uso.entrada ? uso : undefined, buscas || undefined, uso.entrada > 0)
    }
  }

/** Explica um artigo a partir do resumo: sem ferramentas. */
export const explicarClaude =
  (chave: string | null, criar: CriarCliente = criarCliente): ExplicarIA =>
  async (pedido, sinal) => {
    try {
      const { type, schema } = zodOutputFormat(ArtigoExplicadoSchema)
      const mensagem = await criar(opcoesDoCliente(chave)).beta.messages.create(
        {
          model: MODELO_CLAUDE,
          max_tokens: 8000,
          thinking: { type: 'adaptive' },
          output_config: { effort: 'medium', format: { type, schema } },
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          system: INSTRUCOES_DO_ARTIGO,
          messages: [{ role: 'user', content: pedido }],
        },
        { signal: sinal },
      )
      const texto = mensagem.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
      return { stopReason: mensagem.stop_reason, texto, uso: usoDe(mensagem.usage) }
    } catch (erro) {
      registrar(erro)
      throw new FalhaIA(tipoDoErro(erro))
    }
  }

/** O modelo pequeno, para tarefas curtas como tirar os assuntos do vídeo. */
export function curtoClaude(chave: string | null, criar: CriarCliente = criarCliente): ChamarCurto {
  const chamar = async (instrucoes: string, pedido: string, formato: z.ZodType, sinal?: AbortSignal) => {
    const { type, schema } = zodOutputFormat(formato)
    const mensagem = await criar(opcoesDoCliente(chave)).beta.messages.create(
      {
        model: MODELO_CURTO_CLAUDE,
        max_tokens: 4000,
        output_config: { effort: 'low', format: { type, schema } },
        system: instrucoes,
        messages: [{ role: 'user', content: pedido }],
      },
      { signal: sinal, maxRetries: 0 },
    )
    // Numa recusa não há o que ler, mas o gasto conta.
    const texto =
      mensagem.stop_reason === 'refusal' ? '' : mensagem.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
    return { texto, uso: usoDe(mensagem.usage) }
  }
  return Object.assign(chamar, { modelo: MODELO_CURTO_CLAUDE })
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

const codigoDaCausa = (erro: unknown) => {
  const causa = (erro as { cause?: { code?: unknown; cause?: { code?: unknown } } } | null)?.cause
  return causa?.code ?? causa?.cause?.code
}

function registrar(erro: unknown, extras: { pedido?: string | null } = {}): void {
  const api = erro instanceof Anthropic.APIError ? erro : undefined
  const login = erro instanceof WorkloadIdentityError ? erro : undefined
  registrarFalha('Claude', erro instanceof Error ? erro.constructor.name : typeof erro, {
    status: api?.status ?? login?.statusCode,
    tipo: api?.type,
    pedido: api?.requestID ?? login?.requestId ?? extras.pedido,
    // Numa queda de rede, o motivo vem na causa (ECONNRESET, UND_ERR_SOCKET…).
    causa: codigoDaCausa(erro),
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
