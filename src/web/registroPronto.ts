import { aulaPronta, videoPronto } from '../shared/aulaPronta'
import { guardados, type Guardado } from './guardados'
import { aulaEmMemoria } from './preparo'

/** A aula pronta, enquanto o navegador ainda não tem o seu registro. */
export const registroPronto = (): Guardado => ({
  legenda: { videoId: videoPronto.id, titulo: videoPronto.titulo, duracao: videoPronto.duracao, idioma: 'pt', temTempos: true, falas: [] },
  aula: aulaPronta,
  nivel: 'curioso',
  momento: 'ao-vivo',
  parouEm: 0,
  terminou: false,
  respostas: {},
  momentos: [],
  provedor: 'claude',
  atualizadoEm: new Date().toISOString(),
})

/** O que se sabe do vídeo neste navegador; nulo se não há aula. */
export function registroDoVideo(id: string): Guardado | null {
  // Sem espaço no navegador, a aula recém-preparada só existe nesta aba.
  const guardado = guardados.ler(id) ?? aulaEmMemoria(id)
  // A aula pronta vem sempre do código; do navegador, só o que é da pessoa.
  if (id === videoPronto.id) return { ...(guardado ?? registroPronto()), aula: aulaPronta }
  return guardado
}
