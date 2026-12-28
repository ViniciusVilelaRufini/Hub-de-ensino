// Juntar o que uma aba mudou com o que está guardado, que outra aba pode ter mudado.
import type { Aula, Nivel } from '../shared/tipos'
import type { Guardado, Momento } from './guardados'
import { cenasDoNivel } from './sincronia'

export type Mudancas = Partial<Pick<Guardado, 'nivel' | 'momento' | 'parouEm' | 'terminou' | 'momentos' | 'respostas'>>

/** O mesmo conteúdo, sem olhar a ordem das chaves: o que se lê do navegador pode vir em outra ordem. */
const escrever = (v: unknown) =>
  JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x))

export const igual = (a: unknown, b: unknown) => a === b || escrever(a) === escrever(b)

export function cenaNoTempo(aula: Aula, nivel: Nivel, t: number): string | null {
  const cena = cenasDoNivel(aula, nivel).findLast((c) => c.inicio !== null && c.inicio <= t)
  return cena && (cena.fim === null || t < cena.fim) ? cena.id : null
}

/** Só o que a aba criou, mudou ou apagou desde `antes`. */
function juntarMomentos(salvos: Momento[], antes: Momento[], atuais: Momento[], cena: (m: Momento) => Momento): Momento[] {
  const anteriores = new Map(antes.map((m) => [m.id, m]))
  const ids = new Set(atuais.map((m) => m.id))
  const juntos = salvos.filter((m) => ids.has(m.id) || !anteriores.has(m.id))
  for (const momento of atuais) {
    if (igual(anteriores.get(momento.id), momento)) continue
    const i = juntos.findIndex((m) => m.id === momento.id)
    if (i < 0) juntos.push(cena(momento))
    else juntos[i] = cena(momento)
  }
  return juntos
}

/**
 * Aplica sobre o guardado o que a aba mudou de `antes` para `agora`, vendo a aula `aulaDaAba`.
 * Se o guardado já tem outra aula, as respostas da aba não valem para ela, e os momentos ganham as cenas dela.
 */
export function aplicar(salvo: Guardado, antes: Mudancas, agora: Mudancas, aulaDaAba: Aula): Guardado {
  const mudancas = Object.fromEntries(
    Object.entries(agora).filter(([campo, valor]) => !igual(antes[campo as keyof Mudancas], valor)),
  ) as Mudancas
  const outraAula = !igual(salvo.aula, aulaDaAba)
  if (outraAula) delete mudancas.respostas
  if (mudancas.momentos)
    mudancas.momentos = juntarMomentos(salvo.momentos, antes.momentos ?? [], mudancas.momentos, (m) =>
      outraAula ? { ...m, cenaId: cenaNoTempo(salvo.aula, salvo.nivel, m.t) } : m,
    )
  return { ...salvo, ...mudancas }
}
