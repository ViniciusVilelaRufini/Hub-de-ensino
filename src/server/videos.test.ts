import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buscarVideos, esquecerVideos } from './videos'

const CHAVE = 'AIzaSEGREDO-DA-PESSOA-0123456789abcd'
const json = (dados: unknown, status = 200) => new Response(JSON.stringify(dados), { status })
const busca = {
  items: [
    { id: { videoId: 'aaaaaaaaaaa' }, snippet: { title: 'Fotoss&#237;ntese &amp; &quot;luz&quot; <b>já</b>', channelTitle: 'Canal &#39;A&#39;' } },
    { id: { videoId: 'bbbbbbbbbbb' }, snippet: { title: 'Outro', channelTitle: 'B' } },
    { id: { videoId: 'ruim"><img' }, snippet: { title: 'x', channelTitle: 'x' } },
  ],
}
const detalhes = {
  items: [
    { id: 'aaaaaaaaaaa', contentDetails: { duration: 'PT1H2M3S' } },
    { id: 'bbbbbbbbbbb', contentDetails: { duration: 'PT45S' } },
  ],
}
const respostas = () => vi.fn(async (url: string | URL | Request, _?: RequestInit) => json(String(url).includes('/search?') ? busca : detalhes))

beforeEach(() => esquecerVideos())
afterEach(() => vi.restoreAllMocks())

describe('buscarVideos', () => {
  it('pede só vídeos que dá para exibir, com busca segura e em português; a chave vai no cabeçalho', async () => {
    const pedir = respostas()
    const r = await buscarVideos('fotossíntese', CHAVE, pedir)
    const [primeiro, segundo] = pedir.mock.calls
    const url = new URL(String(primeiro![0]))
    expect(url.origin + url.pathname).toBe('https://www.googleapis.com/youtube/v3/search')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      safeSearch: 'strict',
      relevanceLanguage: 'pt',
      q: 'fotossíntese',
    })
    expect(new URL(String(segundo![0])).searchParams.get('id')).toBe('aaaaaaaaaaa,bbbbbbbbbbb')
    for (const [endereco, opcoes] of pedir.mock.calls) {
      expect(String(endereco)).not.toContain('SEGREDO')
      expect(new Headers(opcoes!.headers).get('x-goog-api-key')).toBe(CHAVE)
      expect(opcoes!.redirect).toBe('error')
    }
    expect(r).toEqual({
      ok: true,
      valor: [
        { videoId: 'aaaaaaaaaaa', titulo: 'Fotossíntese & "luz" já', canal: "Canal 'A'", duracao: 3723, capa: 'https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg' },
        { videoId: 'bbbbbbbbbbb', titulo: 'Outro', canal: 'B', duracao: 45, capa: 'https://i.ytimg.com/vi/bbbbbbbbbbb/mqdefault.jpg' },
      ],
    })
  })

  it('a mesma busca em 24 horas não repete o pedido, sem diferenciar acentos e maiúsculas', async () => {
    let agora = 1_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => agora)
    const pedir = respostas()
    await Promise.all([buscarVideos('Fotossíntese', CHAVE, pedir), buscarVideos('fotossintese', CHAVE, pedir)])
    await buscarVideos('  FOTOSSINTESE ', CHAVE, pedir)
    expect(pedir).toHaveBeenCalledTimes(2)
    agora += 24 * 3600 * 1000 + 1
    await buscarVideos('fotossintese', CHAVE, pedir)
    expect(pedir).toHaveBeenCalledTimes(4)
  })

  it.each([
    [403, { error: { errors: [{ reason: 'quotaExceeded' }] } }, 'limite'],
    [403, { error: { errors: [{ reason: 'rateLimitExceeded' }] } }, 'limite'],
    [429, {}, 'limite'],
    [400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } }, 'chave-recusada'],
    [403, { error: { errors: [{ reason: 'forbidden' }] } }, 'chave-recusada'],
    [500, {}, 'indisponivel'],
    [400, {}, 'indisponivel'],
  ])('erro %s vira %#, sem chave em lugar nenhum, e não fica guardado', async (status, corpo, erro) => {
    const log = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'log'), vi.spyOn(console, 'error')]
    const pedir = vi.fn(async () => json({ ...corpo, eco: CHAVE }, status))
    const r = await buscarVideos('x y', CHAVE, pedir)
    expect(r).toEqual({ ok: false, erro })
    await buscarVideos('x y', CHAVE, pedir)
    expect(pedir).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(log.flatMap((l) => l.mock.calls))).not.toContain('SEGREDO')
  })

  it('sem rede ou com resposta estranha: indisponível', async () => {
    const semRede = vi.fn(async () => {
      throw new Error(`falhou com ${CHAVE}`)
    })
    expect(await buscarVideos('a', CHAVE, semRede)).toEqual({ ok: false, erro: 'indisponivel' })
    expect(await buscarVideos('b', CHAVE, vi.fn(async () => new Response('<html>')))).toEqual({ ok: false, erro: 'indisponivel' })
  })

  it('nada achado não pede a duração', async () => {
    const pedir = vi.fn(async () => json({ items: [] }))
    expect(await buscarVideos('zzz', CHAVE, pedir)).toEqual({ ok: true, valor: [] })
    expect(pedir).toHaveBeenCalledTimes(1)
  })
})

describe('quando a duração falha', () => {
  it('mostra os vídeos achados, sem duração', async () => {
    esquecerVideos()
    const pedir = vi.fn(async (url: string | URL | Request) =>
      String(url).includes('/search?')
        ? new Response(JSON.stringify({ items: [{ id: { videoId: 'aaaaaaaaaaa' }, snippet: { title: 'T', channelTitle: 'C' } }] }))
        : new Response('', { status: 500 }),
    )
    expect(await buscarVideos('x', 'chave', pedir as unknown as typeof fetch)).toMatchObject({ ok: true, valor: [{ titulo: 'T', duracao: 0 }] })
  })
})
