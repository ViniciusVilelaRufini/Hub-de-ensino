import { z } from 'zod'

export const FalaSchema = z.object({
  /** Segundos desde o começo do vídeo; nulo quando a transcrição não tem tempos. */
  inicio: z.number().nonnegative().nullable(),
  texto: z.string(),
})

export const LegendaSchema = z.object({
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  titulo: z.string(),
  duracao: z.number().positive().nullable(),
  idioma: z.string(),
  temTempos: z.boolean(),
  falas: z.array(FalaSchema),
})

export const ErroLegendaSchema = z.enum([
  'link-invalido',
  'video-bloqueado',
  'video-indisponivel',
  'sem-legenda',
  'limite',
])

export type Fala = z.infer<typeof FalaSchema>
export type Legenda = z.infer<typeof LegendaSchema>
export type ErroLegenda = z.infer<typeof ErroLegendaSchema>
export type Resultado<T, E> = { ok: true; valor: T } | { ok: false; erro: E }

// A aula. A IA preenche este formato como saída estruturada, então ele não usa
// z.record, recursão, transform nem refine, e usa z.union (anyOf, não oneOf).
// A coerência entre as partes é conferida por validarAula.

export const NivelSchema = z.enum(['curioso', 'estudante'])

export const AreaSchema = z.enum([
  'saude',
  'matematica',
  'fisica',
  'quimica',
  'biologia',
  'historia',
  'geografia',
  'linguas',
  'literatura',
  'filosofia',
  'sociedade',
  'economia',
  'tecnologia',
  'artes',
  'outra',
])

export const NOMES_AREAS: Record<z.infer<typeof AreaSchema>, string> = {
  saude: 'Saúde',
  matematica: 'Matemática',
  fisica: 'Física',
  quimica: 'Química',
  biologia: 'Biologia',
  historia: 'História',
  geografia: 'Geografia',
  linguas: 'Línguas',
  literatura: 'Literatura',
  filosofia: 'Filosofia',
  sociedade: 'Sociedade',
  economia: 'Economia',
  tecnologia: 'Tecnologia',
  artes: 'Artes',
  outra: 'Outra área',
}

export const TextosSchema = z.object({ curioso: z.string(), estudante: z.string() })

const ColunaSchema = z.object({ titulo: z.string(), pontos: z.array(z.string()) })

export const DiagramaSchema = z.union([
  z.object({ tipo: z.literal('passos'), itens: z.array(z.string()) }),
  z.object({ tipo: z.literal('comparacao'), esquerda: ColunaSchema, direita: ColunaSchema }),
  z.object({
    tipo: z.literal('ecg'),
    tracados: z.array(
      z.object({
        ritmo: z.enum(['normal', 'fibrilacao-ventricular', 'taquicardia-ventricular', 'assistolia']),
        legenda: z.string(),
      }),
    ),
  }),
  z.object({
    tipo: z.literal('funcao'),
    // linear ax+b · quadrática ax²+bx+c · seno a·sen(bx)+c · exponencial a·e^(bx)+c
    forma: z.enum(['linear', 'quadratica', 'seno', 'exponencial']),
    a: z.number(),
    b: z.number(),
    c: z.number(),
    xMin: z.number(),
    xMax: z.number(),
    marcarRaizes: z.boolean(),
  }),
  z.object({ tipo: z.literal('conta'), linhas: z.array(z.string()), resultado: z.string() }),
  z.object({
    tipo: z.literal('partes'),
    todo: z.string(),
    partes: z.array(z.object({ nome: z.string(), descricao: z.string() })),
  }),
  z.object({
    tipo: z.literal('linha-do-tempo'),
    eventos: z.array(z.object({ quando: z.string(), oque: z.string() })),
  }),
  z.object({
    tipo: z.literal('ciclo'),
    etapas: z.array(z.object({ nome: z.string(), descricao: z.string() })),
  }),
  z.object({
    tipo: z.literal('causas'),
    causas: z.array(z.string()),
    fato: z.string(),
    consequencias: z.array(z.string()),
  }),
  z.object({
    tipo: z.literal('classificacao'),
    raiz: z.string(),
    grupos: z.array(z.object({ nome: z.string(), exemplos: z.array(z.string()) })),
  }),
  z.object({
    tipo: z.literal('trecho'),
    texto: z.string(),
    // `parte` é um pedaço exato de `texto`.
    notas: z.array(z.object({ parte: z.string(), comentario: z.string() })),
  }),
])

export const FonteArtigoSchema = z.object({
  id: z.string(),
  titulo: z.string(),
  revista: z.string(),
  ano: z.number().nullable(),
  url: z.string(),
  tipo: z.enum(['diretriz', 'revisao-sistematica', 'revisao', 'estudo', 'sem-revisao-por-pares']),
})

export const CenaSchema = z.object({
  id: z.string(),
  inicio: z.number().nullable(),
  fim: z.number().nullable(),
  soEstudante: z.boolean(),
  titulo: TextosSchema,
  explicacao: TextosSchema,
  outroJeito: TextosSchema,
  naVidaReal: z.string().nullable(),
  fonteIds: z.array(z.string()),
  diagrama: z.object({ curioso: DiagramaSchema.nullable(), estudante: DiagramaSchema.nullable() }),
})

export const AulaSchema = z.object({
  fontes: z.array(FonteArtigoSchema),
  materia: AreaSchema,
  resumo: TextosSchema,
  cenas: z.array(CenaSchema),
  mapa: z.object({
    raiz: z.string(),
    ramos: z.array(
      z.object({
        nome: z.string(),
        itens: z.array(z.object({ nome: TextosSchema, cenaId: z.string(), soEstudante: z.boolean() })),
      }),
    ),
  }),
  perguntas: z.array(
    z.object({
      texto: z.string(),
      opcoes: z.array(z.string()),
      certa: z.number(),
      explicacao: z.string(),
    }),
  ),
  glossario: z.array(z.object({ termo: z.string(), significado: z.string() })),
  cartoes: z.array(
    z.object({
      id: z.string(),
      frente: z.string(),
      verso: z.string(),
      cenaId: z.string(),
      soEstudante: z.boolean(),
    }),
  ),
})

/** De onde veio a informação de uma resposta. Só endereços https. */
const Https = z.string().max(2000).regex(/^https:\/\/[^\s]+$/)
export const FonteDaRespostaSchema = z.union([
  FonteArtigoSchema.extend({ url: Https }),
  z.object({ titulo: z.string().max(400), url: Https }),
])

export const RespostaEstudoSchema = z.object({
  titulo: z.string(),
  materia: AreaSchema,
  explicacao: TextosSchema,
  diagrama: z.object({ curioso: DiagramaSchema.nullable(), estudante: DiagramaSchema.nullable() }),
  glossario: z.array(z.object({ termo: z.string(), significado: z.string() })),
  cartoes: z.array(z.object({ frente: z.string(), verso: z.string(), soEstudante: z.boolean() })),
  fontes: z.array(FonteDaRespostaSchema),
  origem: z.enum(['hub', 'video', 'internet', 'ia']),
  /** Segundos do vídeo citados pela resposta. */
  momentos: z.array(z.number()).optional(),
  emergencia: z.boolean(),
  /** O que a IA marcou, para quando as regras não viram nada. */
  aviso: z.enum(['samu', 'cvv', 'ambos']).optional(),
  /** Guardada antes e mostrada de novo, sem custo. A origem continua a de quando nasceu. */
  reaproveitada: z.boolean().optional(),
  /** O vídeo de onde veio a resposta do hub. */
  videoId: z.string().optional(),
})

/** Um artigo explicado em português simples, só a partir do resumo dele. */
export const ArtigoExplicadoSchema = z.object({
  titulo: z.string(),
  materia: AreaSchema,
  estudado: z.string(),
  encontrado: z.string(),
  /** Vazio quando o resumo não declara nenhuma. */
  limitacoes: z.string(),
})
export type ArtigoExplicado = z.infer<typeof ArtigoExplicadoSchema>

export type FonteDaResposta = z.infer<typeof FonteDaRespostaSchema>
export type RespostaEstudo = z.infer<typeof RespostaEstudoSchema>
/** Onde a pessoa está quando pergunta. Com `video`, a IA recebe a aula e a legenda. */
export type Contexto = {
  videoId: string
  cenaId: string | null
  nivel?: Nivel
  t?: number | null
  video?: { legenda: Legenda; aula: Aula }
} | null

export type Nivel = z.infer<typeof NivelSchema>
export type Area = z.infer<typeof AreaSchema>
export type Textos = z.infer<typeof TextosSchema>
export type Diagrama = z.infer<typeof DiagramaSchema>
export type FonteArtigo = z.infer<typeof FonteArtigoSchema>
export type Cena = z.infer<typeof CenaSchema>
export type Aula = z.infer<typeof AulaSchema>

export const ProvedorSchema = z.enum(['claude', 'openai'])
export type Provedor = z.infer<typeof ProvedorSchema>

export type Etapa = 'artigos' | 'assuntos' | 'diagramas'
export type ErroIA = 'sem-acesso' | 'sem-credito' | 'limite' | 'recusada' | 'indisponivel' | 'resposta-invalida' | 'restrito' | 'plano-indisponivel'

/** O que o site sabe de uma conexão. A chave nunca sai do servidor: só os 4 últimos caracteres. */
export type Conexao = {
  provedor: Provedor
  modo: 'chave' | 'login'
  final: string | null
  ativa: boolean
  /** Só no login: há uma chave nas variáveis do computador, e é a conta dela que paga. */
  chaveNoAmbiente?: boolean
}

/** Tokens gastos numa geração, somando as tentativas. */
export type Uso = { entrada: number; saida: number }

export type ErroAula = ErroIA | 'sem-conexao'
/** Recusas do próprio servidor, antes de falar com o YouTube ou com a IA. */
export type ErroDoServidor =
  | 'pedido-invalido'
  | 'pedido-grande'
  | 'legenda-invalida'
  | 'legenda-longa'
  | 'chave-invalida'
  | 'sem-conexao'
  | 'origem-recusada'
  | 'nao-encontrado'
  | 'falha'

/** Uma linha da resposta de `/api/aula`. `custo` em dólares, estimado; nulo se o preço é desconhecido. */
/** Uma resposta paga, como fica guardada: a pergunta, quando, e o que veio. */
export type RespostaSalva = { id: string; pergunta: string; guardadaEm: string; resposta: RespostaEstudo }

export type LinhaDaAula =
  | { etapa: Etapa }
  /** `semArtigos`: a busca não trouxe nenhum artigo de apoio. */
  /** `guardada`: veio do acervo, sem custo. */
  | { aula: Aula; uso: Uso; custo: number | null; semArtigos?: true; guardada?: true }
  | { erro: ErroAula; uso?: Uso; custo?: number | null; peloMenos?: true }
