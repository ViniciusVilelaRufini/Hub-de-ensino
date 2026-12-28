import type { Aula, Cena, Nivel } from '../shared/tipos'

export type Situacao = {
  /** Última cena que já começou; nula antes da primeira. */
  cena: Cena | null
  /** Posição da cena entre as do nível; -1 quando não há. */
  indice: number
  /** O momento está fora de todo trecho de cena do nível. */
  quieto: boolean
  proxima: Cena | null
}

export function cenasDoNivel(aula: Aula, nivel: Nivel): Cena[] {
  return nivel === 'estudante' ? aula.cenas : aula.cenas.filter((cena) => !cena.soEstudante)
}

/** O que mostrar no tempo `t` do vídeo. Cenas sem tempo nunca são "a do momento". */
export function situacaoEm(aula: Aula, t: number, nivel: Nivel): Situacao {
  // O player pode informar NaN antes de carregar.
  const agora = t > 0 ? t : 0
  const cenas = cenasDoNivel(aula, nivel)
  const indice = cenas.findLastIndex((c) => c.inicio !== null && c.inicio <= agora)
  const cena = cenas[indice] ?? null
  return {
    cena,
    indice,
    quieto: cena === null || cena.fim === null || agora >= cena.fim,
    proxima: cenas.find((c) => c.inicio !== null && c.inicio > agora) ?? null,
  }
}

/**
 * A cena fixada, se o nível atual a mostra; senão, a do momento. Com uma fixada
 * escondida pelo nível e antes da primeira cena, a anterior visível ou a primeira.
 */
export function cenaVisivel(aula: Aula, t: number, nivel: Nivel, fixadaId: string | null): Cena | null {
  const visiveis = cenasDoNivel(aula, nivel)
  const fixada = visiveis.find((cena) => cena.id === fixadaId)
  if (fixada) return fixada
  const doMomento = situacaoEm(aula, t, nivel).cena
  const escondida = aula.cenas.findIndex((cena) => cena.id === fixadaId)
  if (doMomento || escondida < 0) return doMomento
  return visiveis.findLast((cena) => aula.cenas.indexOf(cena) < escondida) ?? visiveis[0] ?? null
}
