// Os exercícios de Praticar, feitos só com o que a aula já tem. A mesma semente dá sempre os mesmos.
import type { Aula, Cena, Diagrama, Nivel } from '../../../shared/tipos'
import { cenasDoNivel } from '../../sincronia'
import { emComum } from '../diagramas/calculos'
import { marcarTermos } from '../marcarTermos'

type Base = {
  id: string
  cenaId: string
  /** Do que se trata: o título da cena, ou o nome do que se separa em grupos. */
  assunto: string
  /** Os textos que a pessoa mexe, na ordem em que aparecem. Nunca é a ordem certa. */
  pecas: string[]
}
export type Exercicio = Base &
  (
    | { tipo: 'ordenar'; certos: string[]; /** Vale qualquer ponto de partida. */ ciclo?: true; /** As datas, só para a resposta. */ quando?: string[] }
    | { tipo: 'agrupar'; grupos: { nome: string; itens: string[] }[] }
    | { tipo: 'ligar'; pares: { termo: string; significado: string; cenaId: string }[] }
  )
export type De<T extends Exercicio['tipo']> = Extract<Exercicio, { tipo: T }>

const MAXIMO = 6
const EXEMPLOS = 8
const PARES = 4

/** Sorteio repetível (mulberry32): `Math.random` não aceita semente. */
function sorteio(semente: number) {
  let s = semente >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), s | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}
type Acaso = () => number

function embaralhar<T>(itens: T[], acaso: Acaso): T[] {
  const novos = [...itens]
  for (let i = novos.length - 1; i > 0; i--) {
    const j = Math.floor(acaso() * (i + 1))
    ;[novos[i], novos[j]] = [novos[j]!, novos[i]!]
  }
  return novos
}

/** Embaralha até não estar certo; trocar os dois primeiros resolve o azar repetido. */
function desarrumar(certos: string[], acaso: Acaso, certo: (ordem: string[]) => boolean): string[] {
  for (let vez = 0; vez < 20; vez++) {
    const ordem = embaralhar(certos, acaso)
    if (!certo(ordem)) return ordem
  }
  const [a, b, ...resto] = certos
  return [b!, a!, ...resto]
}

/**
 * O texto sem o que não muda o sentido: acento, maiúscula e pontuação. Sinal de conta e vírgula de
 * número ficam. Sinônimos escritos de outro jeito passam: isso só a IA perceberia.
 */
function igual(t: string): string {
  const cru = t.trim().toLocaleLowerCase('pt-BR')
  const limpo = cru
    .normalize('NFD')
    // U+0338 é o risco de "≠": sem ele, viraria "=".
    .replace(/(?!\u0338)\p{Mn}/gu, '')
    .replace(/(?<!\d)[.,]|[.,](?!\d)|[;:!?…"'“”‘’«»()[\]]/gu, ' ')
    .replace(/(?<=\p{L})[-–—](?=\p{L})|\s[-–—](?=\s)/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return limpo || cru
}
const semRepetir = (textos: string[]) => textos.every((t) => t.trim()) && new Set(textos.map(igual)).size === textos.length

type Ordem = Pick<De<'ordenar'>, 'certos' | 'ciclo'>

/** A ordem certa; no ciclo, girada para o começo mais parecido com o que a pessoa fez. */
export function giroMaisProximo({ certos, ciclo }: Ordem, feita: string[]): string[] {
  if (!ciclo) return certos
  const giros = certos.map((_, i) => [...certos.slice(i), ...certos.slice(0, i)])
  // No empate, o giro em que mais peças já estão no lugar: menos coisa se mexe na resposta.
  const acertos = giros.map((g) => emComum(g, feita).emA.size + g.filter((t, i) => t === feita[i]).length / 10)
  return giros[acertos.indexOf(Math.max(...acertos))]!
}

/** Quem precisa mudar de lugar. As que só foram empurradas pelas outras não contam. */
export function foraDaOrdem(ordem: Ordem, feita: string[]): string[] {
  const { emB } = emComum(giroMaisProximo(ordem, feita), feita)
  return feita.filter((_, i) => !emB.has(i))
}

const ORDINAIS = ['primeir', 'segund', 'terceir', 'quart', 'quint', 'sext', 'sétim', 'oitav', 'non', 'décim']
const ORDINAL = `(?:${ORDINAIS.join('|')})[oa]`
/** "1ª: carvão", "2) aço", "Terceira – rádio": o número, o que separa e o resto. */
const NUMERADO = new RegExp(`^\\s*(?:\\(?(\\d+)(?:\\s*\\.?\\s*[ªº°])?|(${ORDINAL}))\\s*([.):]+|[–—-])\\s+(.+)$`, 'isu')
/** O começo que diz o lugar do fato: "2ª Guerra", "Primeira viagem", "3. rádio". */
const POSICAO = new RegExp(`^\\s*(?:\\d+\\s*\\.?[ªº°]|\\(?\\d+[.)]+\\s+\\p{L}|${ORDINAL}(?![\\p{L}-]))`, 'iu')

/**
 * Tira a numeração só quando a lista toda é numerada 1, 2, 3 na ordem da aula. Na dúvida, nenhum
 * texto muda: "8 - 3 = 5" e "1 – 2 dias" também começam com número, e cortados diriam outra coisa.
 */
function semNumeracao(textos: string[]): string[] {
  const limpos = textos.flatMap((texto, i) => {
    const [, numero, ordinal, separa, resto] = NUMERADO.exec(texto) ?? []
    if (!separa || !resto) return []
    const lugar = numero ? Number(numero) : 1 + ORDINAIS.findIndex((o) => ordinal!.toLocaleLowerCase('pt-BR').startsWith(o))
    // Depois do traço ou dos dois-pontos pode vir uma conta ou um intervalo, não um fato.
    const conta = /^[^\p{L}"“‘'(]/u.test(resto) || (/[:–—-]/.test(separa) && /[=≠<>≤≥]/.test(resto))
    return lugar === i + 1 && !conta ? [resto] : []
  })
  return limpos.length === textos.length ? limpos : textos
}

function ordenar(cena: Cena, d: Diagrama, base: Omit<Base, 'pecas'>, acaso: Acaso): De<'ordenar'> | null {
  const textos = semNumeracao(
    d.tipo === 'passos' ? d.itens : d.tipo === 'ciclo' ? d.etapas.map((e) => e.nome) : d.tipo === 'linha-do-tempo' ? d.eventos.map((e) => e.oque) : [],
  )
  // O fato que entrega o lugar dele fica de fora; a ordem dos outros continua valendo.
  const datas = d.tipo === 'linha-do-tempo' ? d.eventos.map((e) => e.quando) : null
  const ficam = textos.map((t) => !datas || !POSICAO.test(t))
  const certos = textos.filter((_, i) => ficam[i])
  const quando = datas?.filter((_, i) => ficam[i])
  // Dois fatos na mesma data teriam duas ordens certas.
  if (certos.length < 3 || certos.length > 6 || !semRepetir(certos) || (quando && !semRepetir(quando))) return null
  const ordem: Ordem = d.tipo === 'ciclo' ? { certos, ciclo: true } : { certos }
  const pecas = desarrumar(certos, acaso, (feita) => foraDaOrdem(ordem, feita).length === 0)
  return { ...base, id: `${cena.id}:ordenar`, tipo: 'ordenar', ...ordem, ...(quando && { quando }), pecas }
}

function agrupar(cena: Cena, d: Diagrama, base: Omit<Base, 'pecas'>, acaso: Acaso): De<'agrupar'> | null {
  if (d.tipo !== 'classificacao') return null
  const vezes = new Map<string, number>()
  for (const g of d.grupos) for (const e of new Set(g.exemplos.map(igual))) vezes.set(e, (vezes.get(e) ?? 0) + 1)
  const grupos = d.grupos
    .map(({ nome, exemplos }) => ({
      nome,
      itens: exemplos.filter((e, i) => e.trim() && vezes.get(igual(e)) === 1 && exemplos.findIndex((o) => igual(o) === igual(e)) === i),
    }))
    .filter((g) => g.itens.length > 0)
  if (grupos.length < 2 || grupos.length > 3 || !semRepetir(grupos.map((g) => g.nome))) return null
  // Um de cada grupo por vez, até encher: nenhum grupo fica vazio.
  const filas = grupos.map((g) => embaralhar(g.itens, acaso))
  const escolhidos = new Set<string>()
  for (let vez = 0; vez < EXEMPLOS; vez++) for (const [e] of filas.map((f) => f.slice(vez))) if (e && escolhidos.size < EXEMPLOS) escolhidos.add(e)
  if (escolhidos.size < 3) return null
  const finais = grupos.map((g) => ({ nome: g.nome, itens: g.itens.filter((e) => escolhidos.has(e)) }))
  const todos = finais.flatMap((g) => g.itens)
  const pecas = desarrumar(todos, acaso, (feita) => feita.every((t, i) => t === todos[i]))
  return { ...base, id: `${cena.id}:agrupar`, assunto: d.raiz, tipo: 'agrupar', grupos: finais, pecas }
}

type Par = De<'ligar'>['pares'][number]

/** O par com os textos já limpos: limpar de novo a cada comparação travaria a tela em um glossário grande. */
type Candidato = { par: Par; termo: string; significado: string }

/** O significado de um fala do outro: o par errado pareceria certo. */
const seMisturam = (a: Candidato, b: Candidato) => {
  // Do começo da palavra em diante, para pegar o plural; os curtos, só inteiros.
  const fala = (significado: string, termo: string) => ` ${significado} `.includes(termo.length > 3 ? ` ${termo}` : ` ${termo} `)
  return fala(a.significado, b.termo) || fala(b.significado, a.termo)
}

/** Quatro pares que não se misturam, se houver, qualquer que seja o sorteio. */
function quatroQueCombinam(restam: Candidato[], ja: Candidato[] = []): Candidato[] | null {
  if (ja.length === PARES) return ja
  for (const [i, c] of restam.entries()) {
    // Só segue com quem combina com este: a busca encolhe a cada escolha.
    const achados = quatroQueCombinam(restam.slice(i + 1).filter((o) => !seMisturam(c, o)), [...ja, c])
    if (achados) return achados
  }
  return null
}

function ligar(aula: Aula, cenas: Cena[], nivel: Nivel, acaso: Acaso): De<'ligar'>[] {
  const candidatos: Candidato[] = []
  for (const { termo, significado } of aula.glossario) {
    if (!termo.trim() || !significado.trim()) continue
    const limpo = { termo: igual(termo), significado: igual(significado) }
    if (candidatos.some((c) => c.termo === limpo.termo || c.significado === limpo.significado)) continue
    // O glossário não tem nível: vale o termo que aparece no que este nível lê.
    const cena = cenas.find((c) =>
      [c.titulo[nivel], c.explicacao[nivel], c.outroJeito[nivel], c.naVidaReal ?? ''].some((t) => marcarTermos(t, [{ termo, significado }]).some((p) => typeof p !== 'string')),
    )
    if (cena) candidatos.push({ ...limpo, par: { termo, significado, cenaId: cena.id } })
  }
  const quartetos: Candidato[][] = []
  let restam = embaralhar(candidatos, acaso)
  for (let destes = quatroQueCombinam(restam); destes && quartetos.length < MAXIMO; destes = quatroQueCombinam(restam)) {
    const usados = destes
    quartetos.push(usados)
    restam = restam.filter((c) => !usados.includes(c))
  }
  return quartetos.map((quarteto) => {
    const destes = quarteto.map((c) => c.par)
    const significados = destes.map((p) => p.significado)
    return {
      id: `ligar:${quarteto.map((c) => c.termo).sort().join('|')}`,
      cenaId: destes[0]!.cenaId,
      assunto: 'Palavras da aula',
      tipo: 'ligar',
      pares: destes,
      pecas: desarrumar(significados, acaso, (feita) => feita.some((t, k) => t === significados[k])),
    }
  })
}

/** Até 6 exercícios do nível, com os tipos alternados. Vazio se a aula não dá material. */
export function montarExercicios(aula: Aula, nivel: Nivel, semente: number): Exercicio[] {
  const acaso = sorteio(semente)
  const cenas = cenasDoNivel(aula, nivel)
  const vistos = new Set<string>()
  const doDesenho = cenas.flatMap((cena) => {
    const d = cena.diagrama[nivel]
    const chave = JSON.stringify(d)
    if (!d || vistos.has(chave)) return []
    vistos.add(chave)
    const base = { id: '', cenaId: cena.id, assunto: cena.titulo[nivel] }
    return ordenar(cena, d, base, acaso) ?? agrupar(cena, d, base, acaso) ?? []
  })
  const sorteados = embaralhar(doDesenho, acaso)
  const filas = [
    sorteados.filter((e) => e.tipo === 'ordenar'),
    ligar(aula, cenas, nivel, acaso),
    sorteados.filter((e) => e.tipo === 'agrupar'),
  ]
  const lista: Exercicio[] = []
  for (let vez = 0; vez < MAXIMO; vez++) for (const [e] of filas.map((f) => f.slice(vez))) if (e && lista.length < MAXIMO) lista.push(e)
  return lista
}
