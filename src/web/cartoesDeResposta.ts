// Os cartões guardados de uma resposta paga. Cada um é uma chave própria, com o número tirado da
// frente e do verso: guardar de novo não repete. Quando rever fica na memória, como os das aulas.
import { z } from 'zod'
import type { Nivel, RespostaEstudo } from '../shared/tipos'
import { memoria } from './memoria'

const PREFIXO = 'hub:cartao-de-resposta:v1:'
/** Na memória, o "vídeo" destes cartões: não é um endereço de vídeo. */
export const DE_RESPOSTA = 'resposta:'

const CartaoSchema = z.object({ frente: z.string(), verso: z.string(), titulo: z.string(), videoId: z.string().nullable() })
export type CartaoDeResposta = z.infer<typeof CartaoSchema>

type DaResposta = Pick<RespostaEstudo, 'titulo' | 'cartoes' | 'videoId'>

function numero(texto: string): string {
  let a = 5381
  let b = 52711
  for (const c of texto.toLowerCase().replace(/\s+/g, ' ').trim()) {
    a = (a * 33) ^ c.codePointAt(0)!
    b = (b * 31) ^ c.codePointAt(0)!
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`
}

/** Os da resposta que valem no nível, com o número de cada um. */
export const cartoesDaResposta = (r: DaResposta, nivel: Nivel) =>
  r.cartoes.filter((c) => nivel === 'estudante' || !c.soEstudante).map((c) => ({ ...c, id: numero(`${c.frente}\n${c.verso}`) }))

export function lerCartaoDeResposta(id: string): CartaoDeResposta | null {
  try {
    const lido = CartaoSchema.safeParse(JSON.parse(localStorage.getItem(PREFIXO + id) ?? 'null'))
    return lido.success ? lido.data : null
  } catch {
    return null
  }
}

export const jaGuardados = (r: DaResposta, nivel: Nivel) =>
  cartoesDaResposta(r, nivel).every((c) => lerCartaoDeResposta(c.id) && memoria.ler(DE_RESPOSTA + c.id, c.id))

/** Falso = não deu para guardar neste navegador. */
export function guardarCartoesDaResposta(r: DaResposta, nivel: Nivel, hoje: string): boolean {
  return cartoesDaResposta(r, nivel).every(({ id, frente, verso }) => {
    try {
      localStorage.setItem(PREFIXO + id, JSON.stringify({ frente, verso, titulo: r.titulo, videoId: r.videoId ?? null }))
    } catch {
      return false
    }
    return memoria.novo(DE_RESPOSTA + id, id, hoje)
  })
}

export function removerCartaoDeResposta(id: string): void {
  try {
    localStorage.removeItem(PREFIXO + id)
  } catch {
    // Sem armazenamento não há o que remover.
  }
  memoria.removerVideo(DE_RESPOSTA + id)
}

/** Quem remove o vídeo leva também os cartões das respostas dadas sobre ele. */
export function removerCartoesDeRespostasDoVideo(videoId: string): void {
  for (const { videoId: onde } of memoria.listar()) {
    if (!onde.startsWith(DE_RESPOSTA)) continue
    const id = onde.slice(DE_RESPOSTA.length)
    if (lerCartaoDeResposta(id)?.videoId === videoId) removerCartaoDeResposta(id)
  }
}
