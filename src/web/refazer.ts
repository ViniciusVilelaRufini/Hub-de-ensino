// Trocar a aula de um vídeo pela nova, e apagar um vídeo com tudo o que é dele.
import type { Aula, Nivel, Provedor } from '../shared/tipos'
import { esquecerDaAba } from './aulasDaAba'
import { guardados, type Guardado } from './guardados'
import { memoria } from './memoria'
import { cenasDoNivel } from './sincronia'

function cenaNoTempo(aula: Aula, nivel: Nivel, t: number): string | null {
  const cena = cenasDoNivel(aula, nivel).findLast((c) => c.inicio !== null && c.inicio <= t)
  return cena && (cena.fim === null || t < cena.fim) ? cena.id : null
}

/** O ponto do vídeo e os momentos ficam; as respostas recomeçam, porque as perguntas mudaram. */
export function trocarAula(atual: Guardado, nova: Aula, provedor: Provedor): Guardado {
  return {
    ...atual,
    aula: nova,
    provedor,
    respostas: {},
    momentos: atual.momentos.map((m) => ({ ...m, cenaId: cenaNoTempo(nova, atual.nivel, m.t) })),
    atualizadoEm: new Date().toISOString(),
  }
}

export function apagarVideo(videoId: string): void {
  guardados.remover(videoId)
  memoria.removerVideo(videoId)
  esquecerDaAba(videoId)
}
