// As conexões com a IA, guardadas num arquivo no perfil da pessoa, fora do projeto.
// A chave fica só no servidor: nada daqui a devolve, e nenhuma mensagem de erro a repete.
import { randomUUID } from 'node:crypto'
import OpenAI from 'openai'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { ChaveInvalida, conferirChave } from '../shared/chaves'
import { ProvedorSchema, type Conexao, type ErroIA, type Provedor, type Resultado } from '../shared/tipos'
import type { ExplicarIA } from './artigo'
import { criarEntradaChatGPT, type EntradaChatGPT } from './chatgpt'
import { FalhaIA, type ChamarIA } from './gerar'
import type { PerguntarIA } from './responder'
import { chamarClaude, curtoClaude, explicarClaude, perguntarClaude, testarClaude } from './provedores/claude'
import { MODELO_CLAUDE, MODELO_CURTO_OPENAI, MODELO_OPENAI } from './provedores/modelos'
import { chamarOpenAI, curtoOpenAI, explicarOpenAI, perguntarOpenAI, testarOpenAI, clienteDoPlano, comTokenDoPlano } from './provedores/openai'

/** A chamada da conexão ativa, com o modelo que ela usa (para estimar o custo). */
export type Chamador = ChamarIA & { modelo: string; provedor: Provedor; perguntar: PerguntarIA; explicar: ExplicarIA }

export type Conexoes = {
  listar(): Promise<Conexao[]>
  /** O que a pessoa precisa saber sobre o arquivo das conexões. */
  aviso?(): string | null
  salvarChave(p: Provedor, chave: string): Promise<void | { aviso: string }>
  usarLogin(p: Provedor): Promise<void>
  ativar(p: Provedor): Promise<void>
  /** `aviso`: algo que a pessoa precisa saber depois de remover. */
  remover(p: Provedor): Promise<void | { aviso: string }>
  /** A entrada com ChatGPT, para as rotas. */
  chatgpt?: Pick<EntradaChatGPT, 'comecar' | 'situacao' | 'motivo' | 'cancelar' | 'conectada' | 'aviso' | 'registrada'>
  testar(p: Provedor): Promise<Resultado<null, ErroIA>>
  chamarAtiva(): Promise<Chamador | null>
  chaveYoutube(): Promise<string | null>
  salvarChaveYoutube(chave: string): Promise<void>
  removerYoutube(): Promise<void>
}

export { ChaveInvalida }

export class SemConexao extends Error {
  override name = 'SemConexao'
}

function chamadorDeChave(p: Provedor, chave: string | null): Chamador {
  if (p === 'claude')
    return Object.assign(chamarClaude(chave), {
      modelo: MODELO_CLAUDE,
      provedor: 'claude' as const,
      curto: curtoClaude(chave),
      perguntar: perguntarClaude(chave),
      explicar: explicarClaude(chave),
    })
  return Object.assign(chamarOpenAI(chave ?? ''), {
    modelo: MODELO_OPENAI,
    provedor: 'openai' as const,
    curto: curtoOpenAI(chave ?? ''),
    perguntar: perguntarOpenAI(chave ?? ''),
    explicar: explicarOpenAI(chave ?? ''),
  })
}

export type ChavesNuvem = {
  ativa?: Provedor | null
  claude?: string | null
  openai?: string | null
  youtube?: string | null
}

/** Conexões sem disco: cada pedido traz suas chaves nos cabeçalhos (usado na Vercel). */
export function criarConexoesNuvem(
  chaves: ChavesNuvem,
  testes = { claude: testarClaude as (chave: string | null) => Promise<void>, openai: testarOpenAI as (chave: string) => Promise<void> },
): Conexoes {
  const ativa = chaves.ativa && chaves[chaves.ativa] ? chaves.ativa : PROVEDORES.find((p) => chaves[p]) ?? null
  const recusar = async () => {
    throw new SemConexao('As chaves ficam guardadas no seu navegador.')
  }
  return {
    listar: async () =>
      PROVEDORES.flatMap((provedor): Conexao[] => {
        const chave = chaves[provedor]
        return chave ? [{ provedor, modo: 'chave', final: chave.slice(-4), ativa: ativa === provedor }] : []
      }),
    salvarChave: recusar,
    usarLogin: recusar,
    ativar: recusar,
    remover: recusar,
    async testar(p) {
      const chave = chaves[p]
      if (!chave) return { ok: false, erro: 'sem-acesso' }
      try {
        await testes[p](chave)
        return { ok: true, valor: null }
      } catch (erro) {
        return { ok: false, erro: erro instanceof FalhaIA ? erro.tipo : 'indisponivel' }
      }
    },
    chamarAtiva: async () => {
      if (!ativa) return null
      const chave = chaves[ativa]
      return chave ? chamadorDeChave(ativa, chave) : null
    },
    chaveYoutube: async () => chaves.youtube ?? null,
    salvarChaveYoutube: recusar,
    removerYoutube: recusar,
  }
}

const ComChave = z.object({ modo: z.literal('chave'), chave: z.string().min(1) })
const ArquivoSchema = z.object({
  ativa: ProvedorSchema.nullable(),
  claude: z.discriminatedUnion('modo', [ComChave, z.object({ modo: z.literal('login') })]).optional(),
  // No login, os tokens do ChatGPT ficam em `chatgpt.json`, na mesma pasta.
  openai: z.discriminatedUnion('modo', [ComChave, z.object({ modo: z.literal('login') })]).optional(),
  /** Chave gratuita da YouTube Data API, só para a busca de vídeos. */
  youtube: z.string().min(1).optional(),
})
type Arquivo = z.infer<typeof ArquivoSchema>

const PROVEDORES = ProvedorSchema.options

export function criarConexoes(
  pasta: string = join(homedir(), '.hub-de-ensino'),
  testes = { claude: testarClaude as (chave: string | null) => Promise<void>, openai: testarOpenAI as (chave: string) => Promise<void> },
  criarEntrada: typeof criarEntradaChatGPT = criarEntradaChatGPT,
): Conexoes {
  const caminho = join(pasta, 'conexoes.json')
  const chatgpt = criarEntrada({
    pasta,
    aoConectar: () =>
      mudar((dados) => {
        dados.openai = { modo: 'login' }
        dados.ativa = 'openai'
      }),
  })
  const AVISO_DA_SAIDA =
    'Saímos neste computador, mas o ChatGPT não confirmou o encerramento do acesso. Confira em chatgpt.com, nas configurações de uso.'

  /** O nome com que um arquivo ilegível foi guardado à parte. */
  let separado: string | null = null

  async function ler(): Promise<Arquivo> {
    let texto: string
    try {
      texto = await readFile(caminho, 'utf8')
    } catch (erro) {
      // Só a falta do arquivo vira vazio: em outra falha, gravar apagaria as conexões.
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return { ativa: null }
      throw erro
    }
    try {
      return ArquivoSchema.parse(JSON.parse(texto))
    } catch {
      // Sai do caminho antes de qualquer gravação: as chaves dele não se perdem.
      const nome = `conexoes.json.corrompido-${Date.now()}`
      try {
        await rename(caminho, join(pasta, nome))
        separado = nome
      } catch (erro) {
        // Outra leitura já o tirou dali.
        if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') throw erro
      }
      return { ativa: null }
    }
  }

  /** Grava num arquivo à parte e troca de uma vez, para nunca ficar pela metade. */
  async function gravar(dados: Arquivo): Promise<void> {
    await mkdir(pasta, { recursive: true, mode: 0o700 })
    // Um provisório que sobrou de uma queda ainda tem a chave.
    for (const nome of await readdir(pasta))
      if (nome.startsWith('conexoes.json.') && nome.endsWith('.tmp')) await rm(join(pasta, nome), { force: true })
    const provisorio = `${caminho}.${randomUUID()}.tmp`
    try {
      await writeFile(provisorio, JSON.stringify(dados), { mode: 0o600, flag: 'wx' })
      await rename(provisorio, caminho)
    } finally {
      await rm(provisorio, { force: true })
    }
  }

  // Uma mudança de cada vez, para duas não lerem o mesmo arquivo e uma apagar a outra.
  let fila: Promise<unknown> = Promise.resolve()
  function mudar(mudanca: (dados: Arquivo) => void): Promise<void> {
    const feita = fila.then(async () => {
      const dados = await ler()
      mudanca(dados)
      if (!dados.ativa || !dados[dados.ativa]) dados.ativa = PROVEDORES.find((p) => dados[p]) ?? null
      await gravar(dados)
    })
    fila = feita.catch(() => {})
    return feita
  }

  return {
    chatgpt,

    aviso: () =>
      separado &&
      `O arquivo das conexões estava ilegível e foi guardado como ${separado}, na pasta .hub-de-ensino do seu usuário. Conecte de novo.`,

    async listar() {
      const dados = await ler()
      return PROVEDORES.flatMap((provedor): Conexao[] => {
        const guardada = dados[provedor]
        if (!guardada) return []
        const final = guardada.modo === 'chave' ? guardada.chave.slice(-4) : null
        const conexao: Conexao = { provedor, modo: guardada.modo, final, ativa: dados.ativa === provedor }
        // No login, o SDK prefere a chave do ambiente. Só avisamos que ela existe, nunca o valor.
        if (guardada.modo === 'login' && (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN))
          conexao.chaveNoAmbiente = true
        return [conexao]
      })
    },

    async salvarChave(p, bruta) {
      const chave = conferirChave(p, bruta)
      // A chave toma o lugar do login: os tokens saem deste computador.
      const saida = p === 'openai' && (await ler()).openai?.modo === 'login' ? await chatgpt.sair() : null
      await mudar((dados) => {
        dados[p] = { modo: 'chave', chave }
      })
      if (saida && !saida.confirmada) return { aviso: AVISO_DA_SAIDA }
    },

    async usarLogin(p) {
      if (p === 'openai' && !(await chatgpt.conectada())) throw new SemConexao('Entre com o ChatGPT primeiro.')
      await mudar((dados) => {
        dados[p] = { modo: 'login' }
      })
    },

    ativar: (p) =>
      mudar((dados) => {
        if (!dados[p]) throw new SemConexao('Essa IA não está conectada.')
        dados.ativa = p
      }),

    async remover(p) {
      const saida = p === 'openai' && (await ler()).openai?.modo === 'login' ? await chatgpt.sair() : null
      await mudar((dados) => {
        delete dados[p]
      })
      if (saida && !saida.confirmada) return { aviso: AVISO_DA_SAIDA }
    },

    async testar(p) {
      const guardada = (await ler())[p]
      if (!guardada) return { ok: false, erro: 'sem-acesso' }
      try {
        if (guardada.modo === 'chave') await testes[p](guardada.chave)
        else if (p === 'claude') await testes.claude(null)
        else if (!(await chatgpt.modelos()).length) return { ok: false, erro: 'sem-acesso' }
        return { ok: true, valor: null }
      } catch (erro) {
        return { ok: false, erro: erro instanceof FalhaIA ? erro.tipo : 'indisponivel' }
      }
    },

    async chaveYoutube() {
      return (await ler()).youtube ?? null
    },

    async salvarChaveYoutube(bruta) {
      const chave = conferirChave('youtube', bruta)
      await mudar((dados) => {
        dados.youtube = chave
      })
    },

    removerYoutube: () =>
      mudar((dados) => {
        delete dados.youtube
      }),

    async chamarAtiva() {
      const dados = await ler()
      const guardada = dados.ativa && dados[dados.ativa]
      if (!guardada) return null
      if (dados.ativa === 'claude') return chamadorDeChave('claude', guardada.modo === 'chave' ? guardada.chave : null)
      if (guardada.modo === 'chave') return chamadorDeChave('openai', guardada.chave)
      const token = await chatgpt.tokenValido()
      // Login vencido: a tela pede para conectar de novo.
      if (!token) return null
      // Se a lista falhar, o pedido à IA mostra o motivo.
      const lista = await chatgpt.modelos().catch(() => [])
      const slug = lista[0] ?? MODELO_OPENAI
      // Os documentos não dizem o tamanho: vale o nome; sem um pequeno, o primeiro.
      const pequeno = lista.find((m) => m === MODELO_CURTO_OPENAI) ?? lista.find((m) => /-(nano|mini|luna)\b/.test(m)) ?? slug
      // O token é conferido a cada pedido: uma aula faz vários, ao longo de minutos.
      const transporte = comTokenDoPlano({ token: (renovar) => chatgpt.tokenValido(renovar), recusar: () => chatgpt.recusar() })
      const doPlano = (modelo: string) => clienteDoPlano(modelo, (opcoes) => new OpenAI({ ...opcoes, fetch: transporte }))
      const criar = doPlano(slug)
      // `plano:` não tem preço: o uso é do plano, sem valor em dólares.
      const curto = Object.assign(curtoOpenAI(token, doPlano(pequeno)), { modelo: `plano:${pequeno}` })
      return Object.assign(chamarOpenAI(token, { limiteDeSaida: null }, criar), { modelo: `plano:${slug}`, provedor: 'openai' as const, curto, perguntar: perguntarOpenAI(token, criar), explicar: explicarOpenAI(token, criar) })
    },
  }
}
