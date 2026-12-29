// Quantas etapas o desenho da cena leva: é o que diz ao mapa quando chega a vez dele.
import type { Diagrama } from '../../shared/tipos'
import { ecg } from './diagramas/Ecg'
import { funcao } from './diagramas/Funcao'
import { causas, classificacao, comparacao, partes } from './diagramas/Grupos'
import { ciclo, conta, linhaDoTempo, passos } from './diagramas/Listas'
import { trecho } from './diagramas/Trecho'

const DESENHOS = { passos, comparacao, ecg, funcao, conta, partes, 'linha-do-tempo': linhaDoTempo, ciclo, causas, classificacao, trecho }

export function etapasDoDesenho(diagrama: Diagrama | null | undefined): number {
  if (!diagrama) return 0
  // O tipo do diagrama escolhe a função que o recebe; o TypeScript não liga um ao outro sozinho.
  const desenhar = DESENHOS[diagrama.tipo] as (d: Diagrama) => { etapas: number }
  return desenhar(diagrama).etapas
}
