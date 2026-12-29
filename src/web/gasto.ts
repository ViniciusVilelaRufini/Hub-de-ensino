// Quanto custa preparar uma aula, como o servidor conta: o que já está guardado, ou sendo preparado, sai de graça.
import { useEffect, useState } from 'react'
import type { Legenda } from '../shared/tipos'
import { consultarAula } from './api'
import { transcricaoColada } from './preparo'
import { comPrazo, porQueFalhou, type SemResposta } from './prazo'

type Estado = Awaited<ReturnType<typeof consultarAula>>

export const consultar = (videoId: string, sinal: AbortSignal, legenda?: Legenda) =>
  consultarAula(videoId, legenda ?? transcricaoColada(videoId), sinal)

/** A aula continua de graça? Sem resposta não se sabe: é falha do servidor, não uma cobrança. */
export async function conferirAgora(videoId: string, legenda?: Legenda): Promise<'de-graca' | 'agora-custa' | SemResposta> {
  try {
    return (await comPrazo((sinal) => consultar(videoId, sinal, legenda))) === 'nova' ? 'agora-custa' : 'de-graca'
  } catch (erro) {
    return porQueFalhou(erro)
  }
}

/**
 * O que dizer do gasto na tela aberta; na dúvida, que é cobrado. A resposta só vale para o `momento`
 * em que foi dada, e voltar à janela pergunta de novo: outra aba pode ter apagado ou cancelado a aula.
 * `momento` nulo: não há o que perguntar, é sempre cobrado.
 */
export function useGasto(videoId: string, legenda: Legenda | undefined, momento: string | null) {
  const [resposta, setResposta] = useState<{ momento: string; estado: Estado } | null>(null)
  useEffect(() => {
    if (momento === null) return
    let pedido = new AbortController()
    const perguntar = () => {
      pedido.abort()
      const este = (pedido = new AbortController())
      const chegou = (estado: Estado) => !este.signal.aborted && setResposta({ momento, estado })
      consultar(videoId, este.signal, legenda).then(chegou, () => chegou('nova'))
    }
    perguntar()
    window.addEventListener('focus', perguntar)
    return () => {
      pedido.abort()
      window.removeEventListener('focus', perguntar)
    }
  }, [videoId, legenda, momento])
  return {
    estado: momento !== null && resposta?.momento === momento ? resposta.estado : ('nova' as const),
    passouACustar: () => setResposta(null),
  }
}
