// Busca artigos em bases abertas, sem chave e sem identificar a pessoa: só o assunto vai no pedido.
// Europe PMC (saúde e biologia), arXiv (matemática, física e computação) e OpenAlex (todas as áreas).
import type { Area, FonteArtigo, Resultado } from '../shared/tipos'

export type Artigo = FonteArtigo & { resumo: string; doi: string | null; gratuito: boolean; citacoes: number }
export type Assunto = { pt: string; en: string; area: Area }
type Falha = 'indisponivel' | 'limite'

const AGENTE = 'hub-de-ensino/0.1'
const PRAZO_POR_BASE = 8000
const SEMANA = 7 * 24 * 60 * 60 * 1000
/** O arXiv pede 3 s entre pedidos seguidos. */
const INTERVALO_DO_ARXIV = 3000

const guardadas = new Map<string, { em: number; artigos: Artigo[] }>()
let proximoDoArxiv = 0

export function esquecerBuscas() {
  guardadas.clear()
  proximoDoArxiv = 0
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** Texto puro: decodifica as entidades e tira as marcas, para nada virar HTML na tela. */
function limpo(bruto: unknown): string {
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

function tipoPelosNomes(titulo: string, tipos: string): FonteArtigo['tipo'] {
  if (/preprint/i.test(tipos)) return 'sem-revisao-por-pares'
  if (/guideline/i.test(tipos) || /\bguidelines?\b|\bdiretriz/i.test(titulo)) return 'diretriz'
  if (/systematic.review|meta-analysis/i.test(`${tipos} ${titulo}`)) return 'revisao-sistematica'
  return /\breview\b/i.test(tipos) ? 'revisao' : 'estudo'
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
          ano: Number(r.pubYear) || null,
          url: doi ? urlDoDoi(doi) : `https://europepmc.org/article/${encodeURIComponent(r.source)}/${encodeURIComponent(r.id)}`,
          tipo: r.source === 'PPR' ? 'sem-revisao-por-pares' : tipoPelosNomes(titulo, tipos),
          resumo: limpo(r.abstractText),
          doi,
          gratuito: r.isOpenAccess === 'Y',
          citacoes: Number(r.citedByCount) || 0,
        },
      ]
    }),
}

/** O OpenAlex guarda o resumo como "palavra → posições". */
function resumoDe(indice: Record<string, number[]> | null | undefined): string {
  const palavras: string[] = []
  for (const [palavra, posicoes] of Object.entries(indice ?? {})) for (const i of posicoes) palavras[i] = palavra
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
          ano: r.publication_year ?? null,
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
          ano: Number(campo('published').slice(0, 4)) || null,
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

/** A OpenAlex atende tudo; as outras reforçam as suas áreas. */
function basesDe(area: Area): Base[] {
  if (area === 'saude' || area === 'biologia') return [europepmc, openalex]
  if (area === 'matematica' || area === 'fisica' || area === 'tecnologia') return [arxiv, openalex]
  return [openalex]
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

async function consultar(base: Base, termo: string, pedir: typeof fetch, sinal?: AbortSignal): Promise<Resultado<Artigo[], Falha>> {
  const url = base.url(termo)
  const antiga = guardadas.get(url)
  if (antiga && Date.now() - antiga.em < SEMANA) return { ok: true, valor: antiga.artigos }
  try {
    if (base === arxiv) {
      const espera = proximoDoArxiv - Date.now()
      proximoDoArxiv = Math.max(Date.now(), proximoDoArxiv) + INTERVALO_DO_ARXIV
      if (espera > 0) await esperar(espera, sinal)
    }
    const prazo = AbortSignal.timeout(PRAZO_POR_BASE)
    const resposta = await pedir(url, { headers: { 'User-Agent': AGENTE }, signal: sinal ? AbortSignal.any([sinal, prazo]) : prazo })
    if (!resposta.ok) return { ok: false, erro: resposta.status === 429 ? 'limite' : 'indisponivel' }
    const artigos = base.ler(await resposta.text())
    guardadas.set(url, { em: Date.now(), artigos })
    return { ok: true, valor: artigos }
  } catch {
    return { ok: false, erro: 'indisponivel' }
  }
}

const ORDEM: FonteArtigo['tipo'][] = ['diretriz', 'revisao-sistematica', 'revisao', 'estudo', 'sem-revisao-por-pares']

/** Diretrizes e revisões primeiro; entre iguais, o mais recente. Citação só desempata: favorece o antigo. */
export function ordenar(artigos: Artigo[]): Artigo[] {
  return [...artigos].sort(
    (a, b) => ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo) || (b.ano ?? 0) - (a.ano ?? 0) || b.citacoes - a.citacoes,
  )
}

/** Junta as bases sem repetir DOI nem título; a cópia com resumo vale mais. */
export function semRepetidos(artigos: Artigo[]): Artigo[] {
  const vistos = new Set<string>()
  return [...artigos]
    .sort((a, b) => Number(!a.resumo) - Number(!b.resumo))
    .filter((a) => {
      const chaves = [a.doi, a.titulo.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')].filter((c) => c !== null && c !== '') as string[]
      if (chaves.some((c) => vistos.has(c))) return false
      chaves.forEach((c) => vistos.add(c))
      return true
    })
}

export async function buscarArtigos(
  a: Assunto,
  limite = 8,
  pedir: typeof fetch = fetch,
  sinal?: AbortSignal,
): Promise<Resultado<Artigo[], Falha>> {
  // Aspas, vírgulas e outros sinais têm sentido nas consultas: ficam só letras, números e hífen.
  const termo = a.en.replace(/[^\p{L}\p{N}'-]+/gu, ' ').trim().slice(0, 80)
  if (!termo) return { ok: true, valor: [] }
  const respostas = await Promise.all(basesDe(a.area).map((base) => consultar(base, termo, pedir, sinal)))
  const certas = respostas.flatMap((r) => (r.ok ? [r.valor] : []))
  if (certas.length === 0)
    return { ok: false, erro: respostas.some((r) => !r.ok && r.erro === 'limite') ? 'limite' : 'indisponivel' }
  return { ok: true, valor: ordenar(semRepetidos(certas.flat())).slice(0, limite) }
}
