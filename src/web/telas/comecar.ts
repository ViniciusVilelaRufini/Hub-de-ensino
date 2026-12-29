import { videoPronto } from '../../shared/aulaPronta'
import { lerConexoes } from '../api'
import { guardarOuManter } from '../aulasDaAba'
import { guardados, type Guardado } from '../guardados'
import { aulaEmMemoria, lerPreparo, preparar, refazer, type Escolhas } from '../preparo'
import { comPrazo, porQueFalhou, type SemResposta } from '../prazo'
import { registroPronto } from '../registroPronto'
import { navegar } from '../rota'

export function enderecoDePreparo(id: string, { nivel, momento, t }: Escolhas): string {
  const busca = new URLSearchParams({ nivel, momento, ...(t === null ? {} : { t: String(t) }) })
  return `/preparar/${id}?${busca}`
}

const endereco = () => window.location.pathname + window.location.search

/**
 * Leva ao vídeo já estudado, a Conectar IA ou à preparação. Devolve por que não deu, se o servidor não respondeu.
 * Se a pessoa saiu da tela enquanto esperava, não faz nada: nem a puxa de volta, nem gasta.
 */
export async function comecar(id: string, escolhas: Escolhas): Promise<SemResposta | null> {
  const guardado = aulaEmMemoria(id) ?? guardados.ler(id)
  if (guardado || id === videoPronto.id) {
    const { nivel, momento, t } = escolhas
    guardarOuManter({ ...(guardado ?? registroPronto()), nivel, momento, atualizadoEm: new Date().toISOString() })
    navegar(`/assistir/${id}${t === null ? '' : `?t=${t}`}`)
    return null
  }
  const conectada = await haConta()
  if (typeof conectada !== 'boolean') return conectada
  const destino = enderecoDePreparo(id, escolhas)
  if (!conectada) irConectar(destino)
  else {
    // Outra aula em preparo (e talvez já cobrada) só é trocada com o clique na tela desta.
    const outra = lerPreparo()
    const cancelaOutra = outra?.fase === 'gerando' && outra.id !== id && window.location.pathname !== `/preparar/${id}`
    navegar(destino, {
      // Da própria preparação, seria a mesma tela duas vezes no histórico.
      substituir: window.location.pathname === `/preparar/${id}`,
      // Quem saiu antes de a tela trocar não gasta.
      junto: () => void (!cancelaOutra && window.location.pathname === `/preparar/${id}` && preparar(id, escolhas)),
    })
  }
  return null
}

/** Depois de a pessoa confirmar que quer pagar por uma aula nova. */
export async function comecarDeNovo(registro: Guardado): Promise<SemResposta | null> {
  const conectada = await haConta()
  if (typeof conectada !== 'boolean') return conectada
  if (!conectada) irConectar(endereco())
  else refazer(registro)
  return null
}

const irConectar = (voltar: string) => navegar(`/conectar?voltar=${encodeURIComponent(voltar)}`)

/** Há conta de IA? O motivo, se o servidor não respondeu; nulo se a pessoa saiu da tela enquanto esperava. */
async function haConta(): Promise<boolean | SemResposta | null> {
  const antes = endereco()
  let conectada: boolean
  try {
    conectada = (await comPrazo(lerConexoes)).some((c) => c.ativa)
  } catch (erro) {
    return porQueFalhou(erro)
  }
  return endereco() === antes ? conectada : null
}
