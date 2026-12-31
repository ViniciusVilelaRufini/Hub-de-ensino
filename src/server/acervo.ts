// O acervo por etiquetas, no perfil da pessoa: temas de aulas já feitas e as próprias aulas.
// Um tema é texto que a IA escreveu a partir de uma legenda: é dado não confiável. É conferido
// ao ler, e nunca vai para o log.
import { createHash, randomUUID } from 'node:crypto'
import { appendFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { AreaSchema, DiagramaSchema, ArtigoExplicadoSchema, RespostaEstudoSchema, TextosSchema, type Aula, type ArtigoExplicado, type RespostaEstudo, type ErroIA, type Legenda, type Provedor, type RespostaSalva, type Uso } from '../shared/tipos'
import { AulaPedidaSchema, revalidar } from './conferir'
import { encontrar, radicais } from './etiquetas'
import { INSTRUCOES, REGRA_DE_RISCO } from './instrucoes'
import { MODELO_CLAUDE, MODELO_OPENAI } from './provedores/modelos'

const curto = z.string().max(200)
const longo = z.string().max(2000)
const lista = z.array(curto).max(40)

const TemaSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{6,32}$/),
  titulo: curto.min(1),
  materia: AreaSchema,
  /** Para a IA julgar se é o mesmo conceito, no mesmo sentido. */
  resumo: curto,
  etiquetas: lista,
  palavras: lista,
  outroJeito: TextosSchema,
  naVidaReal: longo.nullable(),
  diagrama: z.object({ curioso: DiagramaSchema.nullable(), estudante: DiagramaSchema.nullable() }),
  cartoes: z.array(z.object({ frente: longo, verso: longo, soEstudante: z.boolean() })).max(8),
  termos: z.array(z.object({ termo: curto, significado: longo })).max(20),
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
})

export type Tema = z.infer<typeof TemaSchema>

/** Só números e nomes nossos: nada do vídeo. */
export type RegistroDeUso = Uso & {
  provedor: Provedor
  ok: boolean
  erro?: ErroIA
  /** Chamada cortada: os tokens são só os que tinham chegado. */
  peloMenos?: true
  /** O modelo pequeno, que tem outro preço. */
  curto?: Uso & { modelo: string }
  temasEnviados: number
  temasUsados: number
}

export type Acervo = {
  buscar(texto: string, limite?: number): Promise<Tema[]>
  guardar(aula: Aula, legenda: Legenda, opcoes?: { substituir?: boolean }): Promise<void>
  aulaPronta(legenda: Legenda, provedor: Provedor): Promise<Aula | null>
  guardarAula(legenda: Legenda, provedor: Provedor, aula: Aula): Promise<void>
  registrarUso(uso: RegistroDeUso): Promise<void>
  /** Tira os temas e as aulas prontas de um vídeo. */
  esquecerVideo(videoId: string): Promise<void>
}

/** As respostas às dúvidas, para a mesma pergunta não ser paga duas vezes. */
export type AcervoDeRespostas = {
  respostaGuardada(chave: string, videoId: string | null): Promise<RespostaEstudo | null>
  /** Com a `pergunta`, a resposta também aparece nas listas; a de um pedido de ajuda, nunca. */
  guardarResposta(chave: string, videoId: string | null, resposta: RespostaEstudo, pergunta?: string): Promise<void>
  /** As respostas pagas, a mais recente antes. */
  respostasSalvas(): Promise<RespostaSalva[]>
  /** Se há alguma aula guardada deste vídeo, de qualquer legenda. */
  temAula(videoId: string): Promise<boolean>
  /** Um artigo já explicado: pedir de novo não custa. */
  explicacaoGuardada(url: string): Promise<ArtigoExplicado | null>
  guardarExplicacao(url: string, valor: ArtigoExplicado): Promise<void>
}

const MAXIMO_DE_RESPOSTAS = 300
const MAXIMO_DE_TEMAS = 1000
const MAXIMO_DE_AULAS = 200
/** Um tema enorme não é um tema. */
const MAXIMO_DO_TEMA = 20_000
const MODELOS: Record<Provedor, string> = { claude: MODELO_CLAUDE, openai: MODELO_OPENAI }

const hash = (texto: string) => createHash('sha256').update(texto).digest('hex')

/** Muda quando as instruções ou o formato mudam: aula feita com o pedido antigo não serve. */
const versaoDoPedido = () => hash(INSTRUCOES.replace(REGRA_DE_RISCO, '') + JSON.stringify(z.toJSONSchema(AulaPedidaSchema)))

function temasDaAula(aula: Aula, videoId: string): Tema[] {
  return aula.cenas.flatMap((cena) => {
    const titulo = cena.titulo.estudante.trim()
    const explicacao = ` ${radicais(cena.explicacao.estudante)} `
    const termos = aula.glossario.filter((g) => explicacao.includes(` ${radicais(g.termo)} `)).slice(0, 20)
    const tema = TemaSchema.safeParse({
      id: hash(`${aula.materia}|${radicais(titulo)}`).slice(0, 12),
      titulo,
      materia: aula.materia,
      resumo: cena.explicacao.estudante.slice(0, 200),
      etiquetas: [...new Set(aula.mapa.ramos.flatMap((r) => r.itens.filter((i) => i.cenaId === cena.id).flatMap((i) => [i.nome.curioso, i.nome.estudante])))]
        .filter((n) => n.trim())
        .slice(0, 20),
      palavras: termos.map((g) => g.termo),
      outroJeito: cena.outroJeito,
      naVidaReal: cena.naVidaReal,
      diagrama: cena.diagrama,
      cartoes: aula.cartoes.filter((c) => c.cenaId === cena.id).slice(0, 8).map(({ frente, verso, soEstudante }) => ({ frente, verso, soEstudante })),
      termos,
      videoId,
    })
    return tema.success ? [tema.data] : []
  })
}

export function criarAcervo(pasta: string = join(homedir(), '.hub-de-ensino', 'acervo'), versao = versaoDoPedido()): Acervo & AcervoDeRespostas {
  const caminhoDosTemas = join(pasta, 'temas.json')
  const pastaDasAulas = join(pasta, 'aulas')
  const pastaDasRespostas = join(pasta, 'respostas')
  const pastaDosArtigos = join(pasta, 'artigos')
  // Como nas aulas, o nome começa pelo vídeo; "_" é a pergunta feita fora de um vídeo.
  const caminhoDaResposta = (chave: string, videoId: string | null) => join(pastaDasRespostas, `${videoId ?? '_'}-${hash(chave)}.json`)
  // O nome começa pelo vídeo, para dar para esquecer todas as dele.
  const caminhoDaAula = (l: Legenda, p: Provedor) =>
    join(pastaDasAulas, `${l.videoId}-${hash(`${versao}\n${MODELOS[p]}\n${JSON.stringify(l)}`)}.json`)

  async function lerTexto(caminho: string): Promise<string | null> {
    try {
      return await readFile(caminho, 'utf8')
    } catch (erro) {
      // Só a falta do arquivo vira vazio: em outra falha, gravar apagaria o acervo.
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw erro
    }
  }

  /** `estragado`: o texto do arquivo, quando algo nele não dá para ler e se perderia ao gravar. */
  async function lerTemas(): Promise<{ temas: Tema[]; estragado: string | null }> {
    const texto = await lerTexto(caminhoDosTemas)
    if (texto === null) return { temas: [], estragado: null }
    let dados: unknown
    try {
      dados = JSON.parse(texto)
    } catch {
      return { temas: [], estragado: texto }
    }
    if (!Array.isArray(dados)) return { temas: [], estragado: texto }
    const temas = dados.flatMap((d) => {
      const lido = TemaSchema.safeParse(d)
      return lido.success && JSON.stringify(lido.data).length <= MAXIMO_DO_TEMA ? [lido.data] : []
    })
    return { temas, estragado: temas.length < dados.length ? texto : null }
  }

  async function gravarTemas(temas: Tema[], estragado: string | null) {
    await criarPasta(pasta)
    if (estragado !== null) await writeFile(`${caminhoDosTemas}.corrompido-${Date.now()}`, estragado, { mode: 0o600 })
    await gravar(caminhoDosTemas, JSON.stringify(temas.slice(-MAXIMO_DE_TEMAS)))
  }

  const guardadosEm = async (onde: string) => {
    try {
      return (await readdir(onde)).filter((n) => n.endsWith('.json'))
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw erro
    }
  }
  const aulasGuardadas = () => guardadosEm(pastaDasAulas)

  /** Passou do limite, saem os mais antigos. */
  async function podar(onde: string, maximo: number) {
    const nomes = await guardadosEm(onde)
    if (nomes.length <= maximo) return
    const datadas = await Promise.all(nomes.map(async (nome) => ({ nome, em: (await stat(join(onde, nome))).mtimeMs })))
    datadas.sort((a, b) => a.em - b.em)
    for (const { nome } of datadas.slice(0, nomes.length - maximo)) await rm(join(onde, nome), { force: true })
  }

  /** Grava num arquivo à parte e troca de uma vez, para nunca ficar pela metade. */
  async function gravar(caminho: string, texto: string): Promise<void> {
    const provisorio = `${caminho}.${randomUUID()}.tmp`
    try {
      await writeFile(provisorio, texto, { mode: 0o600, flag: 'wx' })
      await rename(provisorio, caminho)
    } finally {
      await rm(provisorio, { force: true })
    }
  }

  const criarPasta = (caminho: string) => mkdir(caminho, { recursive: true, mode: 0o700 })

  // Uma mudança de cada vez, para duas gerações não apagarem os temas uma da outra.
  let fila: Promise<unknown> = Promise.resolve()
  const naFila = <T>(acao: () => Promise<T>): Promise<T> => {
    const feita = fila.then(acao)
    fila = feita.catch(() => {})
    return feita
  }

  return {
    async buscar(texto, limite = 12) {
      return encontrar((await lerTemas()).temas, texto, limite)
    },

    guardar(aula, legenda, { substituir = false } = {}) {
      return naFila(async () => {
        const lidos = await lerTemas()
        const { estragado } = lidos
        const novos = temasDaAula(aula, legenda.videoId)
        // Ao refazer, a aula nova vale mais que o tema guardado de mesmo id, venha de onde vier.
        const trocados = new Set(substituir ? novos.map((t) => t.id) : [])
        const temas = lidos.temas.filter((t) => !trocados.has(t.id))
        const ids = new Set(temas.map((t) => t.id))
        // Cena que veio de um tema repete o material dele: não vira outro.
        const textos = new Set(temas.map((t) => t.outroJeito.estudante))
        for (const tema of novos) {
          if (ids.has(tema.id) || textos.has(tema.outroJeito.estudante)) continue
          ids.add(tema.id)
          textos.add(tema.outroJeito.estudante)
          temas.push(tema)
        }
        await gravarTemas(temas, estragado)
      })
    },

    esquecerVideo(videoId) {
      return naFila(async () => {
        const { temas, estragado } = await lerTemas()
        const ficam = temas.filter((t) => t.videoId !== videoId)
        if (ficam.length < temas.length) await gravarTemas(ficam, estragado)
        for (const nome of await aulasGuardadas())
          if (nome.startsWith(`${videoId}-`)) await rm(join(pastaDasAulas, nome), { force: true })
        for (const nome of await guardadosEm(pastaDasRespostas))
          if (nome.startsWith(`${videoId}-`)) await rm(join(pastaDasRespostas, nome), { force: true })
      })
    },

    async aulaPronta(legenda, provedor) {
      const texto = await lerTexto(caminhoDaAula(legenda, provedor))
      if (texto === null) return null
      try {
        const conferida = revalidar(JSON.parse(texto), legenda)
        return conferida.ok ? conferida.valor : null
      } catch {
        return null
      }
    },

    guardarAula(legenda, provedor, aula) {
      return naFila(async () => {
        await criarPasta(pastaDasAulas)
        await gravar(caminhoDaAula(legenda, provedor), JSON.stringify(aula))
        await podar(pastaDasAulas, MAXIMO_DE_AULAS)
      })
    },

    async respostaGuardada(chave, videoId) {
      const texto = await lerTexto(caminhoDaResposta(chave, videoId))
      if (texto === null) return null
      try {
        const lida = RespostaEstudoSchema.safeParse(JSON.parse(texto))
        return lida.success ? lida.data : null
      } catch {
        return null
      }
    },

    guardarResposta(chave, videoId, resposta, pergunta) {
      return naFila(async () => {
        await criarPasta(pastaDasRespostas)
        const listavel = pergunta && !resposta.emergencia && !resposta.aviso
        await gravar(caminhoDaResposta(chave, videoId), JSON.stringify({ ...resposta, ...(listavel && { pergunta, guardadaEm: new Date().toISOString() }) }))
        await podar(pastaDasRespostas, MAXIMO_DE_RESPOSTAS)
      })
    },

    async respostasSalvas() {
      const salvas = await Promise.all(
        (await guardadosEm(pastaDasRespostas)).map(async (nome): Promise<RespostaSalva[]> => {
          try {
            const dados = JSON.parse((await lerTexto(join(pastaDasRespostas, nome))) ?? 'null')
            const lida = RespostaEstudoSchema.safeParse(dados)
            const { pergunta, guardadaEm } = dados ?? {}
            if (!lida.success || typeof pergunta !== 'string' || typeof guardadaEm !== 'string') return []
            return [{ id: nome.slice(0, -'.json'.length), pergunta, guardadaEm, resposta: lida.data }]
          } catch {
            return []
          }
        }),
      )
      return salvas.flat().sort((a, b) => b.guardadaEm.localeCompare(a.guardadaEm))
    },

    async temAula(videoId) {
      return (await aulasGuardadas()).some((nome) => nome.startsWith(`${videoId}-`))
    },

    async explicacaoGuardada(url) {
      const texto = await lerTexto(join(pastaDosArtigos, `${hash(url)}.json`))
      if (texto === null) return null
      try {
        const lida = ArtigoExplicadoSchema.safeParse(JSON.parse(texto))
        return lida.success ? lida.data : null
      } catch {
        return null
      }
    },

    guardarExplicacao(url, valor) {
      return naFila(async () => {
        await criarPasta(pastaDosArtigos)
        await gravar(join(pastaDosArtigos, `${hash(url)}.json`), JSON.stringify(valor))
        await podar(pastaDosArtigos, MAXIMO_DE_RESPOSTAS)
      })
    },

    async registrarUso(uso) {
      await criarPasta(pasta)
      await appendFile(join(pasta, 'uso.jsonl'), `${JSON.stringify({ quando: new Date().toISOString(), ...uso })}\n`, { mode: 0o600 })
    },
  }
}

/** Acervo sem disco (usado na nuvem, onde cada pessoa guarda as aulas no próprio navegador). */
export function criarAcervoVazio(): Acervo & AcervoDeRespostas {
  return {
    buscar: async () => [],
    guardar: async () => {},
    aulaPronta: async () => null,
    guardarAula: async () => {},
    registrarUso: async () => {},
    esquecerVideo: async () => {},
    respostaGuardada: async () => null,
    guardarResposta: async () => {},
    respostasSalvas: async () => [],
    temAula: async () => false,
    explicacaoGuardada: async () => null,
    guardarExplicacao: async () => {},
  }
}
