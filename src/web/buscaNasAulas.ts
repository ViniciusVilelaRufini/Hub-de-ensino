// Procura nas aulas guardadas neste navegador (e nas que vêm com o hub), sem servidor e sem custo.
import type { Aula, Textos } from '../shared/tipos'
import { COMUNS, radicais } from '../shared/radicais'
import type { Momento } from './guardados'

export type AulaPesquisavel = {
  /** Nulo nas aulas da demonstração, que não têm vídeo. */
  videoId: string | null
  demonstracao?: number
  titulo: string
  aula: Aula
  temTempos: boolean
  momentos: Momento[]
}

export type Achado = {
  chave: string
  videoId: string | null
  video: string
  /** O título da cena, nos dois níveis iguais ao do acervo; nulo quando é o vídeo todo. */
  cena: string | null
  cenaId: string | null
  /** A explicação da cena, para mostrar junto do achado. */
  explicacao: Textos | null
  inicio: number | null
  oQue: 'Vídeo' | 'Cena' | 'Explicação' | 'Termo' | 'Mapa' | 'Anotação'
  trecho: string
  href: string
  pontos: number
}

/** O começo de uma pergunta e as palavras de ligação não precisam aparecer no texto. */
const VAZIAS = new Set(
  radicais(
    'que como por para com sem dos das nos nas uma uns foi foram sao ser esta funciona funcionam serve significa acontece explique quero saber sobre entre quem qual quais porque quando onde',
  ).split(' '),
)

export function palavrasDaBusca(q: string): string[] {
  const todas = radicais(q).split(' ')
  const uteis = todas.filter((p) => p.length > 2 && !VAZIAS.has(p) && !COMUNS.has(p))
  // "pi" ou "IA" sozinhos são o assunto; uma frase só de ligação não é.
  return uteis.length ? uteis : todas.length === 1 && !VAZIAS.has(todas[0]!) ? todas.filter(Boolean) : []
}

const PESOS = { Vídeo: 6, Cena: 5, Termo: 4, Mapa: 3, Anotação: 2, Explicação: 1 } as const

/** Todas as palavras, inteiras, no mesmo texto. */
const contem = (texto: string, palavras: string[]) => {
  const alvo = ` ${radicais(texto)} `
  return palavras.every((p) => alvo.includes(` ${p} `))
}

export const curto = (texto: string) => (texto.length > 180 ? `${texto.slice(0, 177).trimEnd()}…` : texto)

function endereco(a: AulaPesquisavel, inicio: number | null): string {
  const t = a.temTempos && inicio !== null ? inicio : null
  if (a.videoId === null) return `/demonstracao?aula=${a.demonstracao ?? 0}${t === null ? '' : `&t=${t}`}`
  if (!a.temTempos) return `/revisao/${a.videoId}`
  return t === null ? `/assistir/${a.videoId}` : `/assistir/${a.videoId}?t=${t}`
}

function naAula(a: AulaPesquisavel, palavras: string[]): Achado[] {
  /** O melhor achado de cada cena (e um do vídeo todo). */
  const melhores = new Map<string, Achado>()
  const achar = (cenaId: string | null, oQue: Achado['oQue'], texto: string) => {
    if (!contem(texto, palavras)) return
    const cena = a.aula.cenas.find((c) => c.id === cenaId) ?? null
    const chave = `${a.videoId ?? `demo-${a.demonstracao}`}:${cena?.id ?? ''}`
    const antes = melhores.get(chave)
    if (antes && antes.pontos >= PESOS[oQue]) return
    melhores.set(chave, {
      chave,
      videoId: a.videoId,
      video: a.titulo,
      cena: cena ? cena.titulo.estudante : null,
      cenaId: cena?.id ?? null,
      explicacao: cena?.explicacao ?? null,
      inicio: cena?.inicio ?? null,
      oQue,
      trecho: curto(texto),
      href: endereco(a, cena?.inicio ?? null),
      pontos: PESOS[oQue],
    })
  }

  achar(null, 'Vídeo', a.titulo)
  for (const cena of a.aula.cenas) {
    for (const texto of [cena.titulo.estudante, cena.titulo.curioso]) achar(cena.id, 'Cena', texto)
    for (const texto of [cena.explicacao.curioso, cena.explicacao.estudante, cena.outroJeito.curioso, cena.outroJeito.estudante])
      achar(cena.id, 'Explicação', texto)
  }
  for (const g of a.aula.glossario) {
    if (!contem(g.termo, palavras) && !contem(`${g.termo} ${g.significado}`, palavras)) continue
    const termo = radicais(g.termo)
    const cena = a.aula.cenas.find((c) => ` ${radicais(`${c.explicacao.estudante} ${c.explicacao.curioso}`)} `.includes(` ${termo} `))
    achar(cena?.id ?? null, 'Termo', `${g.termo}: ${g.significado}`)
  }
  for (const ramo of a.aula.mapa.ramos)
    for (const item of ramo.itens) for (const nome of [item.nome.estudante, item.nome.curioso]) achar(item.cenaId, 'Mapa', nome)
  for (const m of a.momentos) if (m.nota.trim()) achar(m.cenaId, 'Anotação', m.nota)
  return [...melhores.values()]
}

/** Os melhores primeiro; empatados, na ordem em que as aulas vieram (as mais recentes antes). */
export function buscarNasAulas(q: string, aulas: AulaPesquisavel[], limite = Infinity): Achado[] {
  const palavras = palavrasDaBusca(q)
  if (palavras.length === 0) return []
  return aulas
    .flatMap((a) => naAula(a, palavras))
    .sort((a, b) => b.pontos - a.pontos)
    .slice(0, limite)
}
