import { aulaPronta, videoPronto } from '../shared/aulaPronta'
import type { Guardado } from './guardados'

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
