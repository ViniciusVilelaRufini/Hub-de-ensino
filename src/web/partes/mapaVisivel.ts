import type { Aula, Nivel } from '../../shared/tipos'
import { cenasDoNivel } from '../sincronia'

/** Os ramos e itens que aparecem no nível e até o tempo `ate` (nulo = todos). */
export function ramosVisiveis(aula: Aula, nivel: Nivel, ate: number | null) {
  const cenas = new Set(
    cenasDoNivel(aula, nivel)
      .filter((c) => ate === null || (c.inicio !== null && c.inicio <= ate))
      .map((c) => c.id),
  )
  return aula.mapa.ramos
    .map((ramo, id) => ({
      id,
      nome: ramo.nome,
      itens: ramo.itens
        .map((item, posicao) => ({ ...item, posicao }))
        .filter((item) => cenas.has(item.cenaId) && !(nivel === 'curioso' && item.soEstudante)),
    }))
    .filter((ramo) => ramo.itens.length > 0)
}
