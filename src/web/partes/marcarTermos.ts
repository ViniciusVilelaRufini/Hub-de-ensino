import type { Aula } from '../../shared/tipos'

export type Termo = Aula['glossario'][number]

const literal = (texto: string) => texto.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')

/** Corta o texto nos termos do glossário: cada um só na primeira vez, como foi escrito. */
export function marcarTermos(texto: string, glossario: Termo[]): (string | Termo)[] {
  if (glossario.length === 0) return [texto]
  const porTermo = new Map(glossario.map((g) => [g.termo.trim().toLocaleLowerCase('pt-BR'), g.significado]))
  // Os mais longos primeiro, para vencerem os que estão dentro deles.
  const termos = [...porTermo.keys()].sort((a, b) => b.length - a.length)
  const achar = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${termos.map(literal).join('|')})(?![\\p{L}\\p{M}\\p{N}])`, 'giu')

  const partes: (string | Termo)[] = []
  const usados = new Set<string>()
  let fim = 0
  for (const achado of texto.matchAll(achar)) {
    const chave = achado[0].toLocaleLowerCase('pt-BR')
    if (usados.has(chave)) continue
    usados.add(chave)
    if (achado.index > fim) partes.push(texto.slice(fim, achado.index))
    partes.push({ termo: achado[0], significado: porTermo.get(chave)! })
    fim = achado.index + achado[0].length
  }
  if (fim < texto.length) partes.push(texto.slice(fim))
  return partes
}
