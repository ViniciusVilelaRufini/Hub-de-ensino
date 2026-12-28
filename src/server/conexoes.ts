// As conexões com a IA, guardadas num arquivo no perfil da pessoa, fora do projeto.
// A chave fica só no servidor: nada daqui a devolve, e nenhuma mensagem de erro a repete.
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { ProvedorSchema, type Conexao, type ErroIA, type Provedor, type Resultado } from '../shared/tipos'
import type { ExplicarIA } from './artigo'
import { FalhaIA, type ChamarIA } from './gerar'
import type { PerguntarIA } from './responder'
import { chamarClaude, curtoClaude, explicarClaude, perguntarClaude, testarClaude } from './provedores/claude'
import { MODELO_CLAUDE, MODELO_OPENAI } from './provedores/modelos'
import { chamarOpenAI, curtoOpenAI, explicarOpenAI, perguntarOpenAI, testarOpenAI } from './provedores/openai'

/** A chamada da conexão ativa, com o modelo que ela usa (para estimar o custo). */
export type Chamador = ChamarIA & { modelo: string; provedor: Provedor; perguntar: PerguntarIA; explicar: ExplicarIA }

export type Conexoes = {
  listar(): Promise<Conexao[]>
  salvarChave(p: Provedor, chave: string): Promise<void>
  usarLogin(p: 'claude'): Promise<void>
  ativar(p: Provedor): Promise<void>
  remover(p: Provedor): Promise<void>
  testar(p: Provedor): Promise<Resultado<null, ErroIA>>
  chamarAtiva(): Promise<Chamador | null>
  chaveYoutube(): Promise<string | null>
  salvarChaveYoutube(chave: string): Promise<void>
  removerYoutube(): Promise<void>
}

/** A mensagem é para a pessoa, e nunca leva a chave. */
export class ChaveInvalida extends Error {
  override name = 'ChaveInvalida'
}

export class SemConexao extends Error {
  override name = 'SemConexao'
}

const ComChave = z.object({ modo: z.literal('chave'), chave: z.string().min(1) })
const ArquivoSchema = z.object({
  ativa: ProvedorSchema.nullable(),
  claude: z.discriminatedUnion('modo', [ComChave, z.object({ modo: z.literal('login') })]).optional(),
  // O login do ChatGPT entra aqui na Tarefa 3D.
  openai: ComChave.optional(),
  /** Chave gratuita da YouTube Data API, só para a busca de vídeos. */
  youtube: z.string().min(1).optional(),
})
type Arquivo = z.infer<typeof ArquivoSchema>

const PROVEDORES = ProvedorSchema.options

function conferirChave(p: Provedor | 'youtube', bruta: string): string {
  const chave = bruta.trim()
  const recusar = (mensagem: string): never => {
    throw new ChaveInvalida(mensagem)
  }
  if (!chave) recusar('Cole a chave antes de salvar.')
  if (/\s/.test(chave)) recusar('A chave não pode ter espaços nem quebras de linha. Copie só a chave.')
  if (!/^[\x21-\x7e]+$/.test(chave)) recusar('A chave tem caracteres que não existem em chaves. Copie de novo.')
  if (chave.length < 20 || chave.length > 500) recusar('A chave parece curta ou longa demais. Copie a chave inteira.')
  if (p === 'openai' && chave.startsWith('sk-ant-')) recusar('Essa chave é do Claude. Cole no campo do Claude.')
  if (p === 'claude' && chave.startsWith('sk-') && !chave.startsWith('sk-ant-'))
    recusar('Essa chave é da OpenAI. Cole no campo da OpenAI.')
  if (p === 'youtube' && chave.startsWith('sk-')) recusar('Essa chave é de uma IA. Aqui vai a chave do YouTube.')
  return chave
}

export function criarConexoes(
  pasta: string = join(homedir(), '.hub-de-ensino'),
  testes = { claude: testarClaude as (chave: string | null) => Promise<void>, openai: testarOpenAI as (chave: string) => Promise<void> },
): Conexoes {
  const caminho = join(pasta, 'conexoes.json')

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
      await mudar((dados) => {
        dados[p] = { modo: 'chave', chave }
      })
    },

    async usarLogin(p) {
      if (p !== 'claude') throw new SemConexao('Só o Claude entra pelo login deste computador.')
      await mudar((dados) => {
        dados.claude = { modo: 'login' }
      })
    },

    ativar: (p) =>
      mudar((dados) => {
        if (!dados[p]) throw new SemConexao('Essa IA não está conectada.')
        dados.ativa = p
      }),

    remover: (p) =>
      mudar((dados) => {
        delete dados[p]
      }),

    async testar(p) {
      const guardada = (await ler())[p]
      if (!guardada) return { ok: false, erro: 'sem-acesso' }
      try {
        if (guardada.modo === 'login') await testes.claude(null)
        else await testes[p](guardada.chave)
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
      if (dados.ativa === 'claude') {
        const chave = guardada.modo === 'chave' ? guardada.chave : null
        return Object.assign(chamarClaude(chave), { modelo: MODELO_CLAUDE, provedor: 'claude' as const, curto: curtoClaude(chave), perguntar: perguntarClaude(chave), explicar: explicarClaude(chave) })
      }
      return guardada.modo === 'chave'
        ? Object.assign(chamarOpenAI(guardada.chave), { modelo: MODELO_OPENAI, provedor: 'openai' as const, curto: curtoOpenAI(guardada.chave), perguntar: perguntarOpenAI(guardada.chave), explicar: explicarOpenAI(guardada.chave) })
        : null
    },
  }
}
