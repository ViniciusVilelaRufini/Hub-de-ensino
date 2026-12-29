// O vídeo que a pessoa está vendo, para ir junto da dúvida. Legenda e aula são dado não confiável.
import type { Aula, Legenda, Nivel } from '../shared/tipos'
import { limpar } from './instrucoes'

export type VideoDaPergunta = { legenda: Legenda; aula: Aula; cenaId: string | null; nivel: Nivel; t: number | null }

const LETRAS_DA_LEGENDA = 12_000
const LETRAS_PERTO = 3_000
const LETRAS_DA_FALA = 500
const LETRAS_DO_BLOCO = 20_000
/** Mesmo com muita legenda, as cenas ficam com este espaço. */
const LETRAS_DAS_CENAS = 6_000

const linha = (f: Legenda['falas'][number]) =>
  `${f.inicio === null ? '' : `[${Math.floor(f.inicio)} s] `}${limpar(f.texto.slice(0, LETRAS_DA_FALA))}`

/** Se não cabe, linhas tiradas por igual do começo ao fim. */
function amostra(linhas: string[], limite: number): string[] {
  const total = linhas.reduce((s, l) => s + l.length + 1, 0)
  if (total <= limite) return linhas
  const parte = limite / total
  return linhas.filter((_, i) => Math.floor(i * parte) !== Math.floor((i - 1) * parte))
}

export function blocoDaAula({ legenda, aula, cenaId, nivel, t }: VideoDaPergunta): string {
  const curto = (texto: string, letras = 1500) => limpar(texto.slice(0, letras))
  const cenas = aula.cenas.slice(0, 60).map((c) =>
    [
      c.inicio === null ? '-' : `[${Math.floor(c.inicio)} s]`,
      c.id === cenaId ? '(cena atual)' : null,
      `${curto(c.titulo[nivel], 200)}: ${curto(c.explicacao[nivel])}`,
    ]
      .filter(Boolean)
      .join(' '),
  )
  const perto = t === null ? [] : legenda.falas.filter((f) => f.inicio !== null && f.inicio >= t - 90 && f.inicio <= t + 30)
  const pertoDoMomento = amostra(perto.map(linha), LETRAS_PERTO)
  // O que já vai perto do momento não se repete na legenda inteira.
  const jaForam = new Set(pertoDoMomento)
  const resto = legenda.falas.map(linha).filter((l) => !jaForam.has(l))
  const inicio = [
    '<aula>',
    `Título do vídeo: ${curto(legenda.titulo, 300)}`,
    `Resumo da aula: ${curto(aula.resumo[nivel], 3000)}`,
    'Cenas:',
  ]
  const momento = [
    ...(t === null ? [] : [`Momento atual do vídeo: ${Math.floor(t)} s`]),
    ...(pertoDoMomento.length ? ['Legenda perto do momento atual:', ...pertoDoMomento] : []),
  ]
  const letras = (linhas: string[]) => linhas.reduce((s, l) => s + l.length + 1, 0)
  const sobra = LETRAS_DO_BLOCO - letras(inicio) - letras(momento)
  // Passou do teto: primeiro encurtam as cenas, depois a legenda.
  const paraCenas = Math.max(LETRAS_DAS_CENAS, sobra - Math.min(letras(resto), LETRAS_DA_LEGENDA))
  const porCena = Math.floor(paraCenas / (cenas.length || 1)) - 1
  const curtas = letras(cenas) <= paraCenas ? cenas : cenas.map((c) => c.slice(0, porCena))
  const legendaToda = amostra(resto, Math.min(LETRAS_DA_LEGENDA, sobra - letras(curtas)))
  return [...inicio, ...curtas, ...momento, ...(legendaToda.length ? ['Legenda do vídeo:', ...legendaToda] : []), '</aula>'].join('\n')
}

/** O instante citado, se ele existe: o começo de uma cena ou de uma fala. */
export function momentosQueExistem(citados: number[], { legenda, aula }: VideoDaPergunta): number[] {
  const existentes = [...aula.cenas.map((c) => c.inicio), ...legenda.falas.map((f) => f.inicio)].filter((x) => x !== null)
  const achados = citados.flatMap((m) => {
    const perto = existentes.find((x) => Math.abs(x - m) < 1)
    return perto === undefined ? [] : [perto]
  })
  return [...new Set(achados)].sort((a, b) => a - b).slice(0, 6)
}
