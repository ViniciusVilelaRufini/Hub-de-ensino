// Trocar a aula de um vídeo pela nova, e apagar um vídeo com tudo o que é dele.
import type { Aula, Nivel, Provedor } from '../shared/tipos'
import { esquecerNoServidor } from './api'
import { esquecerDaAba } from './aulasDaAba'
import { guardados, type Guardado } from './guardados'
import { cenaNoTempo } from './juntar'
import { removerCartoesDeRespostasDoVideo } from './cartoesDeResposta'
import { memoria } from './memoria'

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
  removerCartoesDeRespostasDoVideo(videoId)
  esquecerDaAba(videoId)
  // Sem o servidor, a remoção daqui já vale.
  void esquecerNoServidor(videoId).catch(() => {})
}
