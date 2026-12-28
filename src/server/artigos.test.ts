import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buscarArtigos, esquecerBuscas, ordenar, type Artigo } from './artigos'

const amostra = (nome: string) => readFileSync(new URL(`./amostras/${nome}`, import.meta.url), 'utf8')
const EPMC = amostra('europepmc-cardiac-arrest.json')
const OPENALEX = amostra('openalex-industrial-revolution.json')
const ARXIV = amostra('arxiv-quadratic-equation.xml')
const HOSTS = ['doi.org', 'europepmc.org', 'arxiv.org', 'openalex.org']

type Corpos = { epmc?: string | number; openalex?: string | number; arxiv?: string | number }
const vazios = { epmc: '{"resultList":{"result":[]}}', openalex: '{"results":[]}', arxiv: '<feed></feed>' }

/** Um `fetch` falso: cada base devolve o texto dado, ou o código de erro. */
function bases(corpos: Corpos = {}) {
  const pedidos: { url: URL; opcoes: RequestInit }[] = []
  const pedir = vi.fn(async (entrada: string | URL | Request, opcoes: RequestInit = {}) => {
    const url = new URL(String(entrada))
    pedidos.push({ url, opcoes })
    const base = url.host.includes('ebi.ac.uk') ? 'epmc' : url.host.includes('openalex') ? 'openalex' : 'arxiv'
    const corpo = corpos[base] ?? vazios[base]
    return typeof corpo === 'number' ? new Response('', { status: corpo }) : new Response(corpo)
  })
  return { pedir: pedir as unknown as typeof fetch, pedidos, hosts: () => pedidos.map((p) => p.url.host).sort() }
}
const assunto = (area: 'saude' | 'matematica' | 'historia', en = 'cardiac arrest') => ({ pt: 'assunto', en, area })
const achar = async (...args: Parameters<typeof buscarArtigos>) => {
  const r = await buscarArtigos(...args)
  if (!r.ok) throw new Error(r.erro)
  return r.valor
}
const openalex = (...mudancas: object[]) =>
  JSON.stringify({
    results: mudancas.map((m, i) => ({
      id: `https://openalex.org/W${i + 1}`,
      doi: null,
      display_name: `Título ${i + 1}`,
      publication_year: 2020,
      type: 'article',
      cited_by_count: 0,
      is_retracted: false,
      abstract_inverted_index: { resumo: [0], curto: [1] },
      ...m,
    })),
  })

beforeEach(() => esquecerBuscas())
afterEach(() => vi.useRealTimers())

describe('buscarArtigos', () => {
  it.each([
    ['saude', ['api.openalex.org', 'www.ebi.ac.uk']],
    ['matematica', ['api.openalex.org', 'export.arxiv.org']],
    ['historia', ['api.openalex.org']],
  ] as const)('área %s usa as bases certas, sempre com a OpenAlex', async (area, hosts) => {
    const b = bases()
    await achar(assunto(area), 8, b.pedir)
    expect(b.hosts()).toEqual(hosts)
  })

  it('o pedido leva só o assunto e um agente genérico, sem chave nem e-mail', async () => {
    const b = bases()
    await achar(assunto('saude', 'cardiac arrest", OR x:(y)'), 8, b.pedir)
    for (const { url, opcoes } of b.pedidos) {
      expect(url.protocol).toBe('https:')
      expect(url.toString()).not.toMatch(/key|mail|%40/i)
      expect(opcoes.headers).toEqual({ 'User-Agent': 'hub-de-ensino/0.1' })
    }
    // Aspas, vírgulas e operadores do assunto não entram na consulta.
    expect(b.pedidos.find((p) => p.url.host.includes('openalex'))!.url.searchParams.get('filter')).toContain(
      'title_and_abstract.search:"cardiac arrest OR x y",is_retracted:false',
    )
  })

  it.each([
    ['saude', { epmc: EPMC }],
    ['historia', { openalex: OPENALEX }],
    ['matematica', { arxiv: ARXIV }],
  ] as const)('lê a resposta gravada (%s)', async (area, corpos) => {
    const artigos = await achar(assunto(area), 20, bases(corpos).pedir)
    expect(artigos.length).toBeGreaterThanOrEqual(4)
    for (const a of artigos) {
      expect(a.titulo).not.toBe('')
      expect(a.titulo + a.resumo).not.toMatch(/<\/?[a-z]/i)
      expect(a.ano).toBeGreaterThan(1900)
      const url = new URL(a.url)
      expect([url.protocol, HOSTS.includes(url.host)]).toEqual(['https:', true])
    }
    expect(artigos.some((a) => a.resumo.length > 100)).toBe(true)
  })

  it('diretriz recente vem antes de artigo antigo mais citado', async () => {
    const corpo = openalex(
      { display_name: 'Estudo antigo', publication_year: 1995, cited_by_count: 9000 },
      { display_name: '2025 guideline for something', publication_year: 2025, cited_by_count: 3 },
    )
    const artigos = await achar(assunto('historia'), 8, bases({ openalex: corpo }).pedir)
    expect(artigos.map((a) => a.tipo)).toEqual(['diretriz', 'estudo'])
  })

  it('retratado é excluído, mesmo que a base o devolva', async () => {
    const corpo = openalex({ is_retracted: true }, { display_name: 'RETRACTED: algo' }, { display_name: 'Fica' })
    expect((await achar(assunto('historia'), 8, bases({ openalex: corpo }).pedir)).map((a) => a.titulo)).toEqual(['Fica'])
    esquecerBuscas()
    const epmc = JSON.stringify({
      resultList: { result: [{ id: '1', source: 'MED', title: 'x', pubYear: '2020', pubTypeList: { pubType: ['Retracted Publication'] } }] },
    })
    expect(await achar(assunto('saude'), 8, bases({ epmc }).pedir)).toEqual([])
  })

  it('o mesmo DOI em duas bases aparece uma vez; título com HTML vira texto', async () => {
    const epmc = JSON.stringify({
      resultList: {
        result: [{ id: '1', source: 'MED', doi: '10.1/ABC', title: 'Um <i>título</i> &amp; <script>x</script>.', pubYear: '2020', abstractText: '<h4>Fim</h4>p &lt; 0.05' }],
      },
    })
    const corpo = openalex({ doi: 'https://doi.org/10.1/abc', display_name: 'Um título & x.' })
    const artigos = await achar(assunto('saude'), 8, bases({ epmc, openalex: corpo }).pedir)
    expect(artigos).toHaveLength(1)
    expect(artigos[0]).toMatchObject({ titulo: 'Um título & x.', resumo: 'Fim p < 0.05', url: 'https://doi.org/10.1/abc' })
  })

  it('artigo sem resumo aparece na pesquisa', async () => {
    const corpo = openalex({ abstract_inverted_index: null })
    expect((await achar(assunto('historia'), 8, bases({ openalex: corpo }).pedir))[0]!.resumo).toBe('')
  })

  it('preprint leva o aviso', async () => {
    const corpo = openalex({ type: 'preprint' })
    expect((await achar(assunto('historia'), 8, bases({ openalex: corpo }).pedir))[0]!.tipo).toBe('sem-revisao-por-pares')
  })

  it('uma base fora do ar não derruba as outras; todas fora, diz o motivo', async () => {
    expect(await achar(assunto('saude'), 8, bases({ epmc: 500, openalex: openalex({}) }).pedir)).toHaveLength(1)
    esquecerBuscas()
    expect(await buscarArtigos(assunto('saude'), 8, bases({ epmc: 500, openalex: 429 }).pedir)).toEqual({ ok: false, erro: 'limite' })
    expect(await buscarArtigos(assunto('historia'), 8, bases({ openalex: 'não é JSON' }).pedir)).toEqual({ ok: false, erro: 'indisponivel' })
  })

  it('a mesma busca em 7 dias não repete o pedido; depois disso, repete', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-28T12:00:00Z'), toFake: ['Date'] })
    const b = bases({ openalex: openalex({}) })
    await achar(assunto('historia'), 8, b.pedir)
    vi.setSystemTime(new Date('2027-01-03T12:00:00Z'))
    expect(await achar(assunto('historia'), 8, b.pedir)).toHaveLength(1)
    expect(b.pedidos).toHaveLength(1)
    vi.setSystemTime(new Date('2027-01-05T12:00:00Z'))
    await achar(assunto('historia'), 8, b.pedir)
    expect(b.pedidos).toHaveLength(2)
  })

  it('espera 3 s entre pedidos seguidos ao arXiv, e desiste se ninguém mais espera', async () => {
    vi.useFakeTimers()
    const b = bases()
    const noArxiv = () => b.pedidos.filter((p) => p.url.host.includes('arxiv')).length
    await achar(assunto('matematica', 'um'), 8, b.pedir)
    const segunda = buscarArtigos(assunto('matematica', 'dois'), 8, b.pedir)
    await vi.advanceTimersByTimeAsync(2900)
    expect(noArxiv()).toBe(1)
    await vi.advanceTimersByTimeAsync(200)
    expect((await segunda).ok).toBe(true)
    const parar = new AbortController()
    const terceira = buscarArtigos(assunto('matematica', 'três'), 8, b.pedir, parar.signal)
    parar.abort()
    await terceira
    await vi.advanceTimersByTimeAsync(5000)
    expect(noArxiv()).toBe(2)
  })
})

describe('ordenar', () => {
  const a = (tipo: Artigo['tipo'], ano: number, citacoes = 0) => ({ tipo, ano, citacoes }) as Artigo
  it('tipo, depois o mais recente; citações só desempatam', () => {
    const lista = [a('estudo', 2026), a('revisao', 2020), a('diretriz', 2015), a('revisao-sistematica', 2019), a('revisao', 2024, 1), a('revisao', 2024, 9), a('sem-revisao-por-pares', 2027)]
    expect(ordenar(lista).map((x) => [x.tipo, x.ano, x.citacoes])).toEqual([
      ['diretriz', 2015, 0],
      ['revisao-sistematica', 2019, 0],
      ['revisao', 2024, 9],
      ['revisao', 2024, 1],
      ['revisao', 2020, 0],
      ['estudo', 2026, 0],
      ['sem-revisao-por-pares', 2027, 0],
    ])
  })
})
