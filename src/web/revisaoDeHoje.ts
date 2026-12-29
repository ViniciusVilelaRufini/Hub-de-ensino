// Junta os cartões que vencem com a aula de cada um.
import type { Aula } from '../shared/tipos'
import { DE_RESPOSTA, lerCartaoDeResposta } from './cartoesDeResposta'
import { hojeLocal, memoria, paraHoje, type EstadoCartao } from './memoria'
import { registroDoVideo } from './registroPronto'

export type CartaoParaRever = {
  estado: EstadoCartao
  cartao: Pick<Aula['cartoes'][number], 'frente' | 'verso'>
  titulo: string
  inicio: number | null
  /** Veio de uma resposta, não de uma aula: pode não ter vídeo, e se tira um a um. */
  daResposta?: { id: string; videoId: string | null }
}

/** Os cartões cujo vídeo ainda está aqui: sem a aula não há frente nem verso. */
export function cartoesDisponiveis(): CartaoParaRever[] {
  const aulas = new Map<string, ReturnType<typeof registroDoVideo>>()
  return memoria.listar().flatMap((estado): CartaoParaRever[] => {
    if (estado.videoId.startsWith(DE_RESPOSTA)) {
      const c = lerCartaoDeResposta(estado.cartaoId)
      return c ? [{ estado, cartao: c, titulo: c.titulo, inicio: null, daResposta: { id: estado.cartaoId, videoId: c.videoId } }] : []
    }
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
