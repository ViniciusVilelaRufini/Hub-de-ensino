import OpenAI, { type ClientOptions } from 'openai'
import { zodTextFormat } from 'openai/helpers/zod'
import type { z } from 'zod'
import { ArtigoExplicadoSchema } from '../../shared/tipos'
import { INSTRUCOES_DO_ARTIGO, type ExplicarIA } from '../artigo'
import { AulaPedidaSchema } from '../conferir'
import type { ChamarCurto } from '../assuntos'
import { FalhaIA, type ChamarIA, type ErroIA, type Uso } from '../gerar'
import { INSTRUCOES, pedidoDaAula } from '../instrucoes'
import { INSTRUCOES_DA_RESPOSTA, MAXIMO_DE_PESQUISAS, pedidoDaResposta, RespostaPedidaSchema, type Pagina, type PerguntarIA } from '../responder'
import { MODELO_CURTO_OPENAI, MODELO_OPENAI } from './modelos'
import { registrarFalha } from './registro'

export type OpcoesOpenAI = {
  modelo?: string
  /** `null` não envia o limite (o login do ChatGPT não o aceita). */
  limiteDeSaida?: number | null
}

type CriarCliente = (opcoes: ClientOptions) => Pick<OpenAI, 'responses' | 'models'>

const criarCliente: CriarCliente = (opcoes) => new OpenAI(opcoes)

/**
 * O transporte do plano: o token é o do momento de cada pedido; um 401 força uma renovação e repete
 * uma vez; um segundo 401 é recusa de verdade. Num 429 o SDK não insiste.
 */
export function comTokenDoPlano(
  plano: { token(renovar?: boolean): Promise<string | null>; recusar(): void },
  buscar: typeof fetch = fetch,
): typeof fetch {
  return async (url, opcoes) => {
    const pedir = (token: string | null) => {
      const headers = new Headers(opcoes?.headers)
      if (token) headers.set('authorization', `Bearer ${token}`)
      return buscar(url, { ...opcoes, headers })
    }
    const token = await plano.token()
    let r = await pedir(token)
    if (r.status === 401) {
      const novo = await plano.token(true)
      // Só é recusa se o token novo também não passa: sem renovar (rede), nada se conclui.
      if (novo && novo !== token) {
        r = await pedir(novo)
        if (r.status === 401) plano.recusar()
      }
    }
    if (r.status !== 429) return r
    const headers = new Headers(r.headers)
    headers.set('x-should-retry', 'false')
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers })
  }
}

/**
 * Pelo plano ChatGPT a Responses API só aceita `store: false`, `stream: true` e `input` em lista, e
 * recusa vários campos. O modelo é um dos da conta. Quem chamou sem `stream` recebe a resposta final.
 */
export function clienteDoPlano(modelo: string, criar: CriarCliente = criarCliente): CriarCliente {
  return (opcoes) => {
    const cliente = criar(opcoes)
    const create = async (pedido: Record<string, unknown>, extras?: object) => {
      const { max_output_tokens: _a, max_tool_calls: _b, stream, input, ...resto } = pedido
      let eventos: AsyncIterable<OpenAI.Responses.ResponseStreamEvent>
      try {
        eventos = (await cliente.responses.create(
          {
            ...resto,
            model: modelo,
            input: typeof input === 'string' ? [{ role: 'user', content: input }] : input,
            store: false,
            stream: true,
          } as never,
          extras,
        )) as unknown as AsyncIterable<OpenAI.Responses.ResponseStreamEvent>
      } catch (erro) {
        // No plano, um 403 sem código é a admissão recusando (região ou regra da conta).
        if (erro instanceof OpenAI.APIError && erro.status === 403) {
          registrar(erro)
          throw new FalhaIA(erro.code === 'subscription_sharing_user_not_eligible' ? 'plano-indisponivel' : 'restrito')
        }
        throw erro
      }
      if (stream) return eventos
      for await (const e of eventos) {
        if (e.type === 'response.completed' || e.type === 'response.incomplete' || e.type === 'response.failed') {
          const texto = (e.response.output ?? [])
            .flatMap((i) => (i.type === 'message' ? i.content : []))
            .map((p) => (p.type === 'output_text' ? p.text : ''))
            .join('')
          return { ...e.response, output: e.response.output ?? [], output_text: texto }
        }
        if (e.type === 'error') throw new FalhaIA(tipoDoCodigo(e.code))
      }
      throw new FalhaIA('indisponivel')
    }
    return { models: cliente.models, responses: { create } } as unknown as ReturnType<CriarCliente>
  }
}

/** Endereço oficial e sem log: variável de ambiente não desvia a chave nem registra a legenda. */
const opcoesDoCliente = (apiKey: string): ClientOptions => ({ apiKey, baseURL: 'https://api.openai.com/v1', logLevel: 'off' })

/** O formato da aula sem o interpretador do SDK: quem confere a resposta é `gerarAula`. */
export function formatoDaAula() {
  const { type, name, strict, schema } = zodTextFormat(AulaPedidaSchema, 'aula')
  return { type, name, strict, schema }
}

/** Confere o acesso sem gerar texto (e sem custo). */
export async function testarOpenAI(chave: string, criar: CriarCliente = criarCliente): Promise<void> {
  try {
    await criar(opcoesDoCliente(chave)).models.list({ timeout: 10_000, maxRetries: 0 })
  } catch (erro) {
    registrar(erro)
    throw new FalhaIA(tipoDoErro(erro))
  }
}

export const chamarOpenAI =
  (chave: string, opcoes: OpcoesOpenAI = {}, criar: CriarCliente = criarCliente): ChamarIA =>
  async (l, aoReceber, correcao, sinal, artigos, temas) => {
    const { modelo = MODELO_OPENAI, limiteDeSaida = 64000 } = opcoes
    let iniciado = false
    let idDaResposta: string | undefined
    try {
      const eventos = await criar(opcoesDoCliente(chave)).responses.create(
        {
          model: modelo,
          instructions: INSTRUCOES,
          input: pedidoDaAula(l, correcao, artigos, temas),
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
        iniciado = true
        if (evento.type === 'response.created') idDaResposta = evento.response.id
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
            // O filtro de conteúdo é uma recusa: repetir o pedido daria no mesmo.
            const motivo = evento.response.incomplete_details?.reason
            const fim =
              evento.type === 'response.completed' ? 'end_turn' : motivo === 'content_filter' ? 'refusal' : 'max_tokens'
            return { stopReason: recusou ? 'refusal' : fim, texto, uso: usoDe(evento.response.usage) }
          }
          case 'response.failed': {
            const codigo = evento.response.error?.code
            registrarFalha('OpenAI', evento.type, { codigo, resposta: evento.response.id })
            throw new FalhaIA(tipoDoCodigo(codigo), usoDe(evento.response.usage))
          }
          case 'error':
            registrarFalha('OpenAI', 'evento de erro', { codigo: evento.code })
            throw new FalhaIA(tipoDoCodigo(evento.code))
        }
      }
      // O fluxo acabou sem dizer como: conexão cortada.
      registrarFalha('OpenAI', 'fluxo sem fim', { resposta: idDaResposta })
      throw new FalhaIA('indisponivel', undefined, undefined, iniciado)
    } catch (erro) {
      if (erro instanceof FalhaIA) throw erro
      registrar(erro, idDaResposta)
      throw new FalhaIA(tipoDoErro(erro), undefined, undefined, iniciado)
    }
  }

/** Responde uma dúvida com a pesquisa na internet da Responses API. As fontes vêm da ferramenta. */
export const perguntarOpenAI =
  (chave: string, criar: CriarCliente = criarCliente): PerguntarIA =>
  async (pedido, sinal) => {
    try {
      const { type, name, strict, schema } = zodTextFormat(RespostaPedidaSchema, 'resposta')
      const r = await criar(opcoesDoCliente(chave)).responses.create(
        {
          model: MODELO_OPENAI,
          instructions: INSTRUCOES_DA_RESPOSTA,
          input: pedidoDaResposta(pedido),
          tools: [{ type: 'web_search' }],
          max_tool_calls: MAXIMO_DE_PESQUISAS,
          include: ['web_search_call.action.sources'],
          text: { format: { type, name, strict, schema } },
          reasoning: { effort: 'medium' },
          max_output_tokens: 16000,
          store: false,
        },
        { signal: sinal },
      )
      if (r.status === 'failed') {
        registrarFalha('OpenAI', 'response.failed', { codigo: r.error?.code, resposta: r.id })
        const feitas = (r.output ?? []).filter((i) => i.type === 'web_search_call' && i.action?.type === 'search').length
        throw new FalhaIA(tipoDoCodigo(r.error?.code), usoDe(r.usage), feitas || undefined)
      }

      // Os endereços vêm das pesquisas; o título, quando há, das citações.
      const titulos = new Map<string, string>()
      const enderecos = new Set<string>()
      let buscas = 0
      let recusou = false
      for (const item of r.output) {
        if (item.type === 'web_search_call' && item.action?.type === 'search') {
          buscas += 1
          for (const fonte of item.action.sources ?? []) enderecos.add(fonte.url)
        }
        if (item.type !== 'message') continue
        for (const parte of item.content) {
          if (parte.type === 'refusal') recusou = true
          else
            for (const nota of parte.annotations ?? [])
              if (nota.type === 'url_citation') {
                enderecos.add(nota.url)
                titulos.set(nota.url, nota.title)
              }
        }
      }
      const paginas: Pagina[] = [...enderecos].flatMap((url) => {
        try {
          return [{ titulo: titulos.get(url) ?? new URL(url).hostname, url }]
        } catch {
          return []
        }
      })
      const motivo = r.incomplete_details?.reason
      const fim =
        recusou || motivo === 'content_filter' ? 'refusal' : r.status === 'incomplete' ? 'max_tokens' : 'end_turn'
      return { stopReason: fim, texto: r.output_text, uso: usoDe(r.usage), paginas, buscas }
    } catch (erro) {
      if (erro instanceof FalhaIA) throw erro
      registrar(erro)
      throw new FalhaIA(tipoDoErro(erro))
    }
  }

/** Explica um artigo a partir do resumo: sem ferramentas. */
export const explicarOpenAI =
  (chave: string, criar: CriarCliente = criarCliente): ExplicarIA =>
  async (pedido, sinal) => {
    try {
      const { type, name, strict, schema } = zodTextFormat(ArtigoExplicadoSchema, 'artigo')
      const r = await criar(opcoesDoCliente(chave)).responses.create(
        {
          model: MODELO_OPENAI,
          instructions: INSTRUCOES_DO_ARTIGO,
          input: pedido,
          text: { format: { type, name, strict, schema } },
          reasoning: { effort: 'medium' },
          max_output_tokens: 8000,
          store: false,
        },
        { signal: sinal },
      )
      if (r.status === 'failed') throw new FalhaIA(tipoDoCodigo(r.error?.code), usoDe(r.usage))
      const recusou = (r.output ?? []).some((i) => i.type === 'message' && i.content.some((p) => p.type === 'refusal'))
      const motivo = r.incomplete_details?.reason
      const fim = recusou || motivo === 'content_filter' ? 'refusal' : r.status === 'incomplete' ? 'max_tokens' : 'end_turn'
      return { stopReason: fim, texto: r.output_text, uso: usoDe(r.usage) }
    } catch (erro) {
      if (erro instanceof FalhaIA) throw erro
      registrar(erro)
      throw new FalhaIA(tipoDoErro(erro))
    }
  }

/** O modelo pequeno, para tarefas curtas como tirar os assuntos do vídeo. */
export function curtoOpenAI(chave: string, criar: CriarCliente = criarCliente): ChamarCurto {
  const chamar = async (instrucoes: string, pedido: string, formato: z.ZodType, sinal?: AbortSignal) => {
    const { type, name, strict, schema } = zodTextFormat(formato, 'resposta')
    const r = await criar(opcoesDoCliente(chave)).responses.create(
      {
        model: MODELO_CURTO_OPENAI,
        instructions: instrucoes,
        input: pedido,
        text: { format: { type, name, strict, schema } },
        reasoning: { effort: 'low' },
        max_output_tokens: 4000,
        store: false,
      },
      { signal: sinal, maxRetries: 0 },
    )
    return { texto: r.output_text, uso: usoDe(r.usage) }
  }
  return Object.assign(chamar, { modelo: MODELO_CURTO_OPENAI })
}

function registrar(erro: unknown, resposta?: string): void {
  const api = erro instanceof OpenAI.APIError ? erro : undefined
  registrarFalha('OpenAI', erro instanceof Error ? erro.constructor.name : typeof erro, {
    status: api?.status,
    codigo: api?.code,
    tipo: api?.type,
    pedido: api?.requestID,
    resposta,
    causa: (erro as { cause?: { code?: unknown } } | null)?.cause?.code,
  })
}

const usoDe = (uso?: { input_tokens: number; output_tokens: number } | null): Uso => ({
  entrada: uso?.input_tokens ?? 0,
  saida: uso?.output_tokens ?? 0,
})

function tipoDoCodigo(codigo: string | null | undefined): ErroIA {
  if (codigo === 'insufficient_quota') return 'sem-credito'
  if (codigo === 'rate_limit_exceeded' || codigo === 'subscription_sharing_usage_limit_exceeded') return 'limite'
  if (codigo === 'subscription_sharing_user_not_eligible') return 'plano-indisponivel'
  return 'indisponivel'
}

function tipoDoErro(erro: unknown): ErroIA {
  if (!(erro instanceof OpenAI.APIError)) return 'indisponivel'
  if (erro.status === 401 || erro.status === 403) return 'sem-acesso'
  if (erro.code === 'insufficient_quota') return 'sem-credito'
  if (erro.status === 429) return 'limite'
  return tipoDoCodigo(erro.code)
}
