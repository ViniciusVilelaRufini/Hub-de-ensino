// O acervo por etiquetas, no perfil da pessoa: temas de aulas já feitas e as próprias aulas.
// Um tema é texto que a IA escreveu a partir de uma legenda: é dado não confiável. É conferido
// ao ler, e nunca vai para o log.
import { createHash, randomUUID } from 'node:crypto'
import { appendFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { DiagramaSchema, TextosSchema, type Aula, type Legenda, type Provedor } from '../shared/tipos'
import { AulaPedidaSchema, revalidar } from './conferir'
import { encontrar, radicais } from './etiquetas'
import { INSTRUCOES } from './instrucoes'
import { MODELO_CLAUDE, MODELO_OPENAI } from './provedores/modelos'

const curto = z.string().max(200)
const longo = z.string().max(2000)
const lista = z.array(curto).max(40)

const TemaSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{6,32}$/),
  titulo: curto.min(1),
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

export type RegistroDeUso = { provedor: Provedor; entrada: number; saida: number; temasEnviados: number; temasUsados: number }

export type Acervo = {
  buscar(texto: string, limite?: number): Promise<Tema[]>
  guardar(aula: Aula, legenda: Legenda): Promise<void>
  aulaPronta(legenda: Legenda, provedor: Provedor): Promise<Aula | null>
  guardarAula(legenda: Legenda, provedor: Provedor, aula: Aula): Promise<void>
  registrarUso(uso: RegistroDeUso): Promise<void>
}

const MAXIMO_DE_TEMAS = 1000
/** Um tema enorme não é um tema. */
const MAXIMO_DO_TEMA = 20_000
const MODELOS: Record<Provedor, string> = { claude: MODELO_CLAUDE, openai: MODELO_OPENAI }

const hash = (texto: string) => createHash('sha256').update(texto).digest('hex')

/** Muda quando as instruções ou o formato mudam: aula feita com o pedido antigo não serve. */
const versaoDoPedido = () => hash(INSTRUCOES + JSON.stringify(z.toJSONSchema(AulaPedidaSchema)))

function temasDaAula(aula: Aula, videoId: string): Tema[] {
  return aula.cenas.flatMap((cena) => {
    const titulo = cena.titulo.estudante.trim()
    const explicacao = ` ${radicais(cena.explicacao.estudante)} `
    const termos = aula.glossario.filter((g) => explicacao.includes(` ${radicais(g.termo)} `)).slice(0, 20)
    const tema = TemaSchema.safeParse({
      id: hash(`${aula.materia}|${radicais(titulo)}`).slice(0, 12),
      titulo,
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

export function criarAcervo(pasta: string = join(homedir(), '.hub-de-ensino', 'acervo'), versao = versaoDoPedido()): Acervo {
  const caminhoDosTemas = join(pasta, 'temas.json')
  const caminhoDaAula = (l: Legenda, p: Provedor) => join(pasta, 'aulas', `${hash(`${versao}\n${MODELOS[p]}\n${JSON.stringify(l)}`)}.json`)

  async function lerTexto(caminho: string): Promise<string | null> {
    try {
      return await readFile(caminho, 'utf8')
    } catch (erro) {
      // Só a falta do arquivo vira vazio: em outra falha, gravar apagaria o acervo.
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw erro
    }
  }

  /** `estragado`: há um arquivo, mas não dá para ler. */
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
    return { temas, estragado: null }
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

  return {
    async buscar(texto, limite = 12) {
      return encontrar((await lerTemas()).temas, texto, limite)
    },

    guardar(aula, legenda) {
      const feita = fila.then(async () => {
        const { temas, estragado } = await lerTemas()
        const ids = new Set(temas.map((t) => t.id))
        // Cena que veio de um tema repete o material dele: não vira outro.
        const textos = new Set(temas.map((t) => t.outroJeito.estudante))
        for (const tema of temasDaAula(aula, legenda.videoId)) {
          if (ids.has(tema.id) || textos.has(tema.outroJeito.estudante)) continue
          ids.add(tema.id)
          textos.add(tema.outroJeito.estudante)
          temas.push(tema)
        }
        await criarPasta(pasta)
        if (estragado !== null) await writeFile(`${caminhoDosTemas}.corrompido-${Date.now()}`, estragado, { mode: 0o600 })
        await gravar(caminhoDosTemas, JSON.stringify(temas.slice(-MAXIMO_DE_TEMAS)))
      })
      fila = feita.catch(() => {})
      return feita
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

    async guardarAula(legenda, provedor, aula) {
      await criarPasta(join(pasta, 'aulas'))
      await gravar(caminhoDaAula(legenda, provedor), JSON.stringify(aula))
    },

    async registrarUso(uso) {
      await criarPasta(pasta)
      await appendFile(join(pasta, 'uso.jsonl'), `${JSON.stringify({ quando: new Date().toISOString(), ...uso })}\n`, { mode: 0o600 })
    },
  }
}
