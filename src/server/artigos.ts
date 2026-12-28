// Busca artigos em bases abertas, sem chave e sem identificar a pessoa: só o assunto vai no pedido.
// Europe PMC (saúde e biologia), arXiv (matemática, física e computação), OpenAlex (todas as áreas)
// e DOAJ (as áreas que só teriam a OpenAlex, que às vezes recusa pedidos sem chave).
import type { Area, FonteArtigo, Resultado } from '../shared/tipos'

export type Artigo = FonteArtigo & { resumo: string; doi: string | null; gratuito: boolean; citacoes: number }
export type Assunto = { pt: string; en: string; area: Area }
type Falha = 'indisponivel' | 'limite'

const AGENTE = 'hub-de-ensino/0.1'
const PRAZO_POR_BASE = 8000
/** A aula não espera mais que isto pelos artigos. */
export const PRAZO_TOTAL = 12_000
const FOLGA_DO_NOVO_PEDIDO = 2500
const SEMANA = 7 * 24 * 60 * 60 * 1000
/** O arXiv pede 3 s entre pedidos seguidos. */
const INTERVALO_DO_ARXIV = 3000

const guardadas = new Map<string, { em: number; artigos: Artigo[] }>()
let ultimoDoArxiv = 0

export function esquecerBuscas() {
  guardadas.clear()
  ultimoDoArxiv = 0
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** Texto puro: decodifica as entidades e tira as marcas, para nada virar HTML na tela. */
export function limpo(bruto: unknown): string {
  return String(bruto ?? '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (tudo, e: string) => {
      if (e[0] !== '#') return ENTIDADES[e.toLowerCase()] ?? tudo
      const ponto = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
      return ponto <= 0x10ffff ? String.fromCodePoint(ponto) : ''
    })
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:])/g, '$1')
    .trim()
}

const urlDoDoi = (doi: string) => `https://doi.org/${encodeURI(doi)}`
const doiLimpo = (bruto: unknown) =>
  typeof bruto === 'string' && bruto ? bruto.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').toLowerCase() : null

const REVISAO_SISTEMATICA = /systematic review|meta-analysis|revis[ãa]o sistem[áa]tica|meta-?an[áa]lise/i
/** Palavras de quem estuda o que veio depois de uma diretriz, ou o que se faz com ela. */
const SOBRE_DIRETRIZES =
  /\b(after|impact|since|outcomes?|awareness|knowledge|survey|evaluation|audit|barriers?|following)\b|adheren|complian|implement|ader[êe]ncia|ades[ãa]o|barreiras?/i
/** Quem começa assim se apresenta como a diretriz, seja qual for o assunto dela. */
const COMECA_COMO_DIRETRIZ = /^((19|20)\d\d\s+)?(guidelines for|diretri(z|zes) para)\b/i
/** "[ano] guideline(s) …" ou "… guideline(s)": vale se não for um estudo sobre a diretriz. */
const TALVEZ_DIRETRIZ = /^(19|20)\d\d\s+(guidelines?|diretri(z|zes))\b|(guidelines?|diretri(z|zes))\W*$/i

function pareceDiretriz(titulo: string) {
  return COMECA_COMO_DIRETRIZ.test(titulo) || (TALVEZ_DIRETRIZ.test(titulo) && !SOBRE_DIRETRIZES.test(titulo))
}

/** O tipo pelo que a base informa. */
function tipoInformado(tipos: string): FonteArtigo['tipo'] {
  if (/preprint/i.test(tipos)) return 'sem-revisao-por-pares'
  if (/guideline/i.test(tipos)) return 'diretriz'
  if (/systematic.review|meta-analysis/i.test(tipos)) return 'revisao-sistematica'
  return /\breview\b/i.test(tipos) ? 'revisao' : 'estudo'
}

/** Vale o tipo que a base informa; quando ela só diz "artigo", o título ajuda. */
function tipoPelosNomes(titulo: string, tipos: string): FonteArtigo['tipo'] {
  const informado = tipoInformado(tipos)
  if (informado === 'sem-revisao-por-pares' || informado === 'diretriz') return informado
  if (REVISAO_SISTEMATICA.test(titulo)) return 'revisao-sistematica'
  if (informado !== 'estudo') return informado
  return pareceDiretriz(titulo) ? 'diretriz' : 'estudo'
}

function anoDe(bruto: unknown): number | null {
  const ano = Number(bruto)
  return Number.isInteger(ano) && ano > 1000 && ano <= new Date().getFullYear() + 1 ? ano : null
}

const retirado = (titulo: string) => /^\W*(retracted|withdrawn|retraction)\b/i.test(titulo)

type Base = { url: (termo: string) => string; ler: (texto: string) => Artigo[] }

const comParametros = (endereco: string, parametros: Record<string, string>) =>
  `${endereco}?${new URLSearchParams(parametros)}`

const europepmc: Base = {
  url: (termo) =>
    comParametros('https://www.ebi.ac.uk/europepmc/webservices/rest/search', {
      query: `TITLE:"${termo}" AND (PUB_TYPE:"practice guideline" OR PUB_TYPE:"guideline" OR PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis" OR PUB_TYPE:"review") NOT PUB_TYPE:"retracted publication"`,
      format: 'json',
      resultType: 'core',
      pageSize: '20',
    }),
  ler: (texto) =>
    (JSON.parse(texto).resultList.result as any[]).flatMap((r): Artigo[] => {
      const tipos = (r.pubTypeList?.pubType ?? []).join(' ')
      const titulo = limpo(r.title)
      if (!titulo || /retract/i.test(tipos) || retirado(titulo)) return []
      const doi = doiLimpo(r.doi)
      return [
        {
          id: doi ?? `europepmc:${r.source}:${r.id}`,
          titulo,
          revista: limpo(r.journalInfo?.journal?.title),
          ano: anoDe(r.pubYear),
          url: doi ? urlDoDoi(doi) : `https://europepmc.org/article/${encodeURIComponent(r.source)}/${encodeURIComponent(r.id)}`,
          tipo: r.source === 'PPR' ? 'sem-revisao-por-pares' : tipos ? tipoInformado(tipos) : tipoPelosNomes(titulo, ''),
          resumo: limpo(r.abstractText),
          doi,
          gratuito: r.isOpenAccess === 'Y',
          citacoes: Number(r.citedByCount) || 0,
        },
      ]
    }),
}

const ULTIMA_POSICAO = 5000

/** O OpenAlex guarda o resumo como "palavra → posições". */
function resumoDe(indice: Record<string, number[]> | null | undefined): string {
  const palavras: string[] = []
  for (const [palavra, posicoes] of Object.entries(indice ?? {}))
    // Uma posição absurda criaria uma lista gigante.
    for (const i of posicoes) if (Number.isInteger(i) && i >= 0 && i <= ULTIMA_POSICAO) palavras[i] = palavra
  return limpo(palavras.join(' '))
}

const openalex: Base = {
  url: (termo) =>
    comParametros('https://api.openalex.org/works', {
      filter: `title_and_abstract.search:"${termo}",is_retracted:false,type:article|review|preprint|book|book-chapter`,
      per_page: '20',
      select: 'id,doi,display_name,publication_year,type,cited_by_count,is_retracted,primary_location,open_access,abstract_inverted_index',
    }),
  ler: (texto) =>
    (JSON.parse(texto).results as any[]).flatMap((r): Artigo[] => {
      const titulo = limpo(r.display_name)
      const obra = /W\d+$/.exec(r.id ?? '')?.[0]
      if (!titulo || !obra || r.is_retracted || retirado(titulo)) return []
      const doi = doiLimpo(r.doi)
      return [
        {
          id: doi ?? `openalex:${obra}`,
          titulo,
          revista: limpo(r.primary_location?.source?.display_name),
          ano: anoDe(r.publication_year),
          url: doi ? urlDoDoi(doi) : `https://openalex.org/${obra}`,
          tipo: tipoPelosNomes(titulo, String(r.type)),
          resumo: resumoDe(r.abstract_inverted_index),
          doi,
          gratuito: r.open_access?.is_oa === true,
          citacoes: Number(r.cited_by_count) || 0,
        },
      ]
    }),
}

const arxiv: Base = {
  url: (termo) =>
    comParametros('https://export.arxiv.org/api/query', {
      search_query: `ti:"${termo}" OR abs:"${termo}"`,
      max_results: '10',
      sortBy: 'relevance',
    }),
  ler: (texto) => {
    if (!texto.includes('<feed')) throw new Error('resposta inesperada')
    return [...texto.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, entrada]): Artigo[] => {
      const campo = (nome: string) => limpo(new RegExp(`<${nome}[^>]*>([\\s\\S]*?)</${nome}>`).exec(entrada!)?.[1])
      const id = /arxiv\.org\/abs\/([\w./-]+?)(v\d+)?$/.exec(campo('id'))?.[1]
      const titulo = campo('title')
      if (!id || !titulo || retirado(titulo) || /\b(withdrawn|retracted)\b/i.test(campo('arxiv:comment'))) return []
      const doi = doiLimpo(campo('arxiv:doi'))
      const revista = campo('arxiv:journal_ref')
      return [
        {
          id: doi ?? `arxiv:${id}`,
          titulo,
          revista: revista || 'arXiv',
          ano: anoDe(campo('published').slice(0, 4)),
          url: `https://arxiv.org/abs/${id}`,
          // Sem referência de publicação, é um manuscrito que ninguém revisou.
          tipo: revista || doi ? 'estudo' : 'sem-revisao-por-pares',
          resumo: campo('summary'),
          doi,
          gratuito: true,
          citacoes: 0,
        },
      ]
    })
  },
}

const doaj: Base = {
  url: (termo) =>
    `https://doaj.org/api/search/articles/${encodeURIComponent(`bibjson.title:"${termo}" OR bibjson.abstract:"${termo}"`)}?pageSize=20`,
  ler: (texto) =>
    (JSON.parse(texto).results as any[]).flatMap((r): Artigo[] => {
      const dados = r.bibjson ?? {}
      const titulo = limpo(dados.title)
      const obra = /^[\w-]+$/.exec(r.id ?? '')?.[0]
      if (!titulo || !obra || retirado(titulo)) return []
      const doi = doiLimpo(dados.identifier?.find((i: any) => i.type === 'doi')?.id)
      return [
        {
          id: doi ?? `doaj:${obra}`,
          titulo,
          revista: limpo(dados.journal?.title),
          ano: anoDe(dados.year),
          url: doi ? urlDoDoi(doi) : `https://doaj.org/article/${obra}`,
          tipo: tipoPelosNomes(titulo, ''),
          resumo: limpo(dados.abstract),
          doi,
          // O DOAJ só lista revistas de acesso aberto.
          gratuito: true,
          citacoes: 0,
        },
      ]
    }),
}

/**
 * A OpenAlex atende tudo; cada área tem mais uma base. Sem área é a pesquisa geral: três bases, e o
 * arXiv só quando a vez dele está livre (ele pede 3 s entre pedidos).
 */
function basesDe(area: Area | undefined): Base[] {
  if (!area) return [openalex, doaj, europepmc, ...(Date.now() >= ultimoDoArxiv + INTERVALO_DO_ARXIV ? [arxiv] : [])]
  if (area === 'saude' || area === 'biologia') return [europepmc, openalex]
  if (area === 'matematica' || area === 'fisica' || area === 'tecnologia') return [arxiv, openalex]
  return [openalex, doaj]
}

function esperar(ms: number, sinal?: AbortSignal) {
  return new Promise<void>((pronto, falhou) => {
    if (sinal?.aborted) return falhou(sinal.reason)
    const id = setTimeout(pronto, ms)
    sinal?.addEventListener('abort', () => {
      clearTimeout(id)
      falhou(sinal.reason)
    })
  })
}

async function consultar(
  base: Base,
  termo: string,
  pedir: typeof fetch,
  sinal: AbortSignal | undefined,
  ate: number,
): Promise<Resultado<Artigo[], Falha>> {
  const url = base.url(termo)
  const antiga = guardadas.get(url)
  if (antiga && Date.now() - antiga.em < SEMANA) return { ok: true, valor: antiga.artigos }
  const buscar = (limite: number) => {
    const prazo = AbortSignal.timeout(limite)
    return pedir(url, { headers: { 'User-Agent': AGENTE }, signal: sinal ? AbortSignal.any([sinal, prazo]) : prazo })
  }
  try {
    if (base === arxiv) {
      // Ninguém reserva a vez: quem desiste de esperar não deixa um buraco na fila.
      for (let falta; (falta = ultimoDoArxiv + INTERVALO_DO_ARXIV - Date.now()) > 0; ) await esperar(falta, sinal)
      ultimoDoArxiv = Date.now()
    }
    let resposta = await buscar(PRAZO_POR_BASE)
    if (resposta.status === 429 && base === openalex) {
      // Uma tentativa só, e só se a espera pedida e o novo pedido couberem no prazo da aula.
      const espera = (Number(resposta.headers.get('retry-after')) || 1) * 1000
      const sobra = ate - Date.now() - espera
      if (sobra >= FOLGA_DO_NOVO_PEDIDO) {
        await esperar(espera, sinal)
        resposta = await buscar(Math.min(PRAZO_POR_BASE, sobra - 500))
      }
    }
    if (!resposta.ok) return { ok: false, erro: resposta.status === 429 ? 'limite' : 'indisponivel' }
    const artigos = base.ler(await resposta.text())
    guardadas.set(url, { em: Date.now(), artigos })
    return { ok: true, valor: artigos }
  } catch {
    return { ok: false, erro: 'indisponivel' }
  }
}

const simples = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** Nunca exigidas num artigo: ligação em inglês, português e espanhol (já sem acento). */
const VAZIAS = new Set(
  ('and the of in on for to an with ' +
    'de da do das dos em no na nos nas um uma uns umas que se por para com sem ao aos as os entre foi foram ser sao como quem qual quais quando onde porque sobre mais ' +
    'el la los las del en con sin una unos unas cual cuales quien fue son cuando donde').split(' '),
)

/** A palavra no singular e no plural. Curta, só inteira: "war" não é "warming". */
function formasDe(termo: string) {
  const inicio = '(?<![\\p{L}\\p{N}])'
  const comY = /^(..+[^aeiou])(y|ies)$/.exec(termo)
  if (comY) return new RegExp(`${inicio}${comY[1]}(y|ies)`, 'u')
  const raiz = termo.length > 3 ? termo.replace(/s$/, '') : termo
  const simples = `${raiz}${raiz.length > 3 ? '' : '(e?s)?(?![\\p{L}\\p{N}])'}`
  return new RegExp(`${inicio}(${[simples, ...outrosNumeros(termo)].join('|')})`, 'u')
}

/** Plurais do português e do espanhol que não são só um "s": pão/pães, industrial/industriais. */
function outrosNumeros(termo: string): string[] {
  const nasal = /^(.+?)(ao|oes|aes|aos)$/.exec(termo)
  if (nasal) return [`${nasal[1]}(ao|oes|aes|aos)(?![\\p{L}\\p{N}])`]
  const liquida = /^(.{2,}?)([aeo])(l|is)$/.exec(termo)
  if (liquida) return [`${liquida[1]}${liquida[2]}(l|is)(?![\\p{L}\\p{N}])`]
  // "inflación" e "inflaciones".
  const espanhol = /^(.+on)es$/.exec(termo)
  return espanhol ? [espanhol[1]!] : []
}

/** Os termos principais do assunto, procurados no singular ou no plural. */
function termosDe(termo: string) {
  const termos = simples(termo)
    .split(/[\s'-]+/)
    .filter((t) => t.length > 1 && !VAZIAS.has(t))
    .map(formasDe)
  return {
    /** O título e o resumo, juntos, precisam trazer cada um. */
    cobre(a: Artigo) {
      const texto = simples(`${a.titulo} ${a.resumo}`)
      return termos.every((t) => t.test(texto))
    },
    noTitulo(a: Artigo) {
      const titulo = simples(a.titulo)
      return termos.filter((t) => t.test(titulo)).length
    },
  }
}

const ORDEM: FonteArtigo['tipo'][] = ['diretriz', 'revisao-sistematica', 'revisao', 'estudo', 'sem-revisao-por-pares']

/**
 * Primeiro o que traz mais termos do assunto no título; depois diretrizes e revisões; entre iguais, o
 * mais recente. Citação só desempata: favorece o antigo.
 */
export function ordenar(artigos: Artigo[], relevancia: (a: Artigo) => number = () => 0): Artigo[] {
  return [...artigos].sort(
    (a, b) =>
      relevancia(b) - relevancia(a) ||
      ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo) ||
      (b.ano ?? 0) - (a.ano ?? 0) ||
      b.citacoes - a.citacoes,
  )
}

/** Junta as bases sem repetir DOI nem título; a cópia com resumo vale mais. */
export function semRepetidos(artigos: Artigo[]): Artigo[] {
  return primeiraDeCada([...artigos].sort((a, b) => Number(!a.resumo) - Number(!b.resumo)))
}

function primeiraDeCada(artigos: Artigo[]): Artigo[] {
  const ficam: Artigo[] = []
  const onde = new Map<string, number>()
  for (const a of artigos) {
    const chaves = [a.doi, a.titulo.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')].filter((c) => c !== null && c !== '') as string[]
    let i = chaves.map((c) => onde.get(c)).find((n) => n !== undefined)
    if (i === undefined) i = ficam.push(a) - 1
    // No mesmo lugar, a cópia com resumo vale mais que a sem.
    else if (!ficam[i]!.resumo && a.resumo) ficam[i] = a
    chaves.forEach((c) => onde.set(c, i))
  }
  return ficam
}

/** Um de cada lista por vez. */
export const revezar = <T>(listas: T[][]): T[] =>
  Array.from({ length: Math.max(0, ...listas.map((l) => l.length)) }, (_, i) => listas.flatMap((l) => l.slice(i, i + 1))).flat()

export async function buscarArtigos(
  a: Omit<Assunto, 'area'> & { area?: Area },
  limite = 8,
  pedir: typeof fetch = fetch,
  sinal?: AbortSignal,
  {
    ate = Date.now() + PRAZO_TOTAL,
    soComResumo = false,
    aoChegar,
  }: {
    /** Até quando a aula espera; limita a nova tentativa depois de um "tente mais tarde". */
    ate?: number
    /** Para a aula: quem não tem resumo sai antes do corte. */
    soComResumo?: boolean
    /** O que já há, a cada base que responde: uma base lenta não perde o trabalho das outras. */
    aoChegar?: (artigos: Artigo[]) => void
  } = {},
): Promise<Resultado<Artigo[], Falha> & { incompleto?: true }> {
  // Aspas, vírgulas e outros sinais têm sentido nas consultas: ficam só letras, números e hífen.
  const termo = a.en.replace(/[^\p{L}\p{N}'-]+/gu, ' ').trim().slice(0, 80)
  if (!termo) return { ok: true, valor: [] }
  const { cobre, noTitulo } = termosDe(termo)
  const bases = basesDe(a.area)
  const porBase: Artigo[][] = bases.map(() => [])
  const servem = (lista: Artigo[]) => lista.filter((x) => cobre(x) && (!soComResumo || x.resumo))
  const escolher = () => {
    // Na pesquisa geral, uma base de cada vez, para nenhuma encher a página sozinha.
    const escolhidos = a.area
      ? ordenar(semRepetidos(servem(porBase.flat())), noTitulo)
      : primeiraDeCada(revezar(porBase.map((l) => ordenar(servem(l), noTitulo))))
    return escolhidos.slice(0, limite)
  }
  const respostas = await Promise.all(
    bases.map(async (base, i) => {
      const r = await consultar(base, termo, pedir, sinal, ate)
      if (r.ok) {
        porBase[i] = r.valor
        aoChegar?.(escolher())
      }
      return r
    }),
  )
  if (!respostas.some((r) => r.ok))
    return { ok: false, erro: respostas.some((r) => !r.ok && r.erro === 'limite') ? 'limite' : 'indisponivel' }
  const faltou = !a.area && respostas.some((r) => !r.ok)
  return { ok: true, valor: escolher(), ...(faltou ? { incompleto: true as const } : {}) }
}
