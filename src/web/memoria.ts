// Os cartões de memória: quando cada um volta, guardados no navegador, uma chave por vídeo.
// Como nos vídeos guardados: o armazenamento pode faltar, estar cheio ou ter lixo, e nada derruba o site.
// Cada operação relê antes de gravar, para uma aba não desfazer o que a outra fez.
import { z } from 'zod'
import type { Aula, Nivel } from '../shared/tipos'
import { registroDoVideo } from './registroPronto'

const PREFIXO = 'hub:cartoes:v1:'
const copiaDe = (videoId: string) => `hub:copia:v1:${videoId}:cartoes:`

export const INTERVALOS = [1, 3, 7, 14, 30]

const EstadoSchema = z.object({
  videoId: z.string(),
  cartaoId: z.string(),
  passo: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  /** Data local, AAAA-MM-DD. */
  venceEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export type EstadoCartao = z.infer<typeof EstadoSchema>

const data = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')

export const hojeLocal = (agora = new Date()) => data(agora)

function somarDias(dia: string, dias: number): string {
  const [a, m, d] = dia.split('-').map(Number)
  return data(new Date(a!, m! - 1, d! + dias))
}

export function responder(c: EstadoCartao, lembrou: boolean, hoje: string): EstadoCartao {
  const passo = (lembrou ? Math.min(c.passo + 1, INTERVALOS.length - 1) : 0) as EstadoCartao['passo']
  return { ...c, passo, venceEm: somarDias(hoje, INTERVALOS[passo]!) }
}

/** Os vencidos, mais atrasados primeiro. */
export function paraHoje(todos: EstadoCartao[], hoje: string, limite = 20): EstadoCartao[] {
  return todos
    .filter((c) => c.venceEm <= hoje)
    .sort((a, b) => a.venceEm.localeCompare(b.venceEm))
    .slice(0, limite)
}

/** Nulo = há um registro, mas não dá para ler. */
function lerVideo(videoId: string): EstadoCartao[] | null {
  try {
    const texto = localStorage.getItem(PREFIXO + videoId)
    if (texto === null) return []
    const lido = z.array(EstadoSchema).safeParse(JSON.parse(texto))
    return lido.success && lido.data.every((c) => c.videoId === videoId) ? lido.data : null
  } catch {
    return null
  }
}

function gravar(videoId: string, cartoes: EstadoCartao[]): boolean {
  try {
    // Registro ilegível não se perde: o texto cru vai antes para uma cópia à parte.
    const atual = localStorage.getItem(PREFIXO + videoId)
    if (atual !== null && lerVideo(videoId) === null) localStorage.setItem(copiaDe(videoId) + Date.now(), atual)
    localStorage.setItem(PREFIXO + videoId, JSON.stringify(cartoes))
    return true
  } catch {
    return false
  }
}

function chaves(): string[] {
  try {
    return Object.keys(localStorage)
  } catch {
    return []
  }
}

export const memoria = {
  /** Os cartões novos vencem amanhã; os que já estavam ficam como estão. Falso = não deu para guardar. */
  incluir(videoId: string, aula: Aula, nivel: Nivel, hoje: string): boolean {
    const atuais = lerVideo(videoId) ?? []
    const jaHa = new Set(atuais.map((c) => c.cartaoId))
    const novos = aula.cartoes
      .filter((c) => (nivel === 'estudante' || !c.soEstudante) && !jaHa.has(c.id))
      .map((c): EstadoCartao => ({ videoId, cartaoId: c.id, passo: 0, venceEm: somarDias(hoje, INTERVALOS[0]!) }))
    return novos.length === 0 || gravar(videoId, [...atuais, ...novos])
  },

  listar(): EstadoCartao[] {
    return chaves()
      .filter((chave) => chave.startsWith(PREFIXO))
      .flatMap((chave) => lerVideo(chave.slice(PREFIXO.length)) ?? [])
  },

  ler(videoId: string, cartaoId: string): EstadoCartao | null {
    return lerVideo(videoId)?.find((c) => c.cartaoId === cartaoId) ?? null
  },

  salvar(c: EstadoCartao): boolean {
    const outros = (lerVideo(c.videoId) ?? []).filter((outro) => outro.cartaoId !== c.cartaoId)
    return gravar(c.videoId, [...outros, c])
  },

  removerVideo(videoId: string): void {
    try {
      for (const chave of chaves())
        if (chave === PREFIXO + videoId || chave.startsWith(copiaDe(videoId))) localStorage.removeItem(chave)
    } catch {
      // Sem armazenamento não há o que remover.
    }
  },
}

export type CartaoParaRever = { estado: EstadoCartao; cartao: Aula['cartoes'][number]; titulo: string; inicio: number | null }

/** Os cartões cujo vídeo ainda está aqui: sem a aula não há frente nem verso. */
export function cartoesDisponiveis(): CartaoParaRever[] {
  const aulas = new Map<string, ReturnType<typeof registroDoVideo>>()
  return memoria.listar().flatMap((estado) => {
    if (!aulas.has(estado.videoId)) aulas.set(estado.videoId, registroDoVideo(estado.videoId))
    const registro = aulas.get(estado.videoId)
    const cartao = registro?.aula.cartoes.find((c) => c.id === estado.cartaoId)
    if (!registro || !cartao) return []
    const inicio = registro.aula.cenas.find((c) => c.id === cartao.cenaId)?.inicio ?? null
    return [{ estado, cartao, titulo: registro.legenda.titulo, inicio }]
  })
}

/** Os de hoje, na ordem de rever. */
export function revisaoDeHoje(todos = cartoesDisponiveis(), hoje = hojeLocal()): CartaoParaRever[] {
  const porEstado = new Map(todos.map((c) => [c.estado, c]))
  return paraHoje(todos.map((c) => c.estado), hoje).map((e) => porEstado.get(e)!)
}
