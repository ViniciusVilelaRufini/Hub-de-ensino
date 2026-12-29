import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { request, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParabola, aulaParada } from '../shared/exemplos'
import type { Legenda } from '../shared/tipos'
import { criarAcervo } from './acervo'
import { criarApp, type Dependencias } from './app'
import { criarConexoes, type Chamador, type Conexoes } from './conexoes'
import { FalhaIA, type ResultadoDaAula } from './gerar'

const legenda: Legenda = {
  videoId: 'abcdefghijk',
  titulo: 'Parada cardíaca',
  duracao: 522,
  idioma: 'pt',
  temTempos: true,
  falas: [{ inicio: 48, texto: 'SEGREDO DA LEGENDA' }],
}
const CHAVE = 'sk-ant-api03-SEGREDO-claude-AAAA'
const chamador = Object.assign(vi.fn(), { modelo: 'claude-opus-5-6' }) as unknown as Chamador
const uso = { entrada: 1000, saida: 2000 }
const pronta: ResultadoDaAula = { ok: true, valor: aulaParada, uso }

let pasta: string
let servidor: Server
let porta: number
let conexoes: Conexoes

/** Um `gerarAula` falso que só termina quando o teste manda. */
function gerarControlado() {
  const pedidos: { sinal: AbortSignal; terminar: (r?: ResultadoDaAula) => void }[] = []
  const gerarAula = vi.fn(
    (_l, aoAvancar, _c, sinal) =>
      new Promise<ResultadoDaAula>((resolver) => {
        aoAvancar('assuntos')
        pedidos.push({ sinal: sinal!, terminar: (r = pronta) => resolver(r) })
      }),
  ) as NonNullable<Dependencias['gerarAula']> & ReturnType<typeof vi.fn>
  return { gerarAula, pedidos }
}

async function abrir(dep: Dependencias = {}) {
  const app = criarApp({ conexoes, site: null, ...dep })
  servidor = await new Promise<Server>((pronto) => {
    const s = app.listen(0, '127.0.0.1', () => pronto(s))
  })
  porta = (servidor.address() as AddressInfo).port
}

type Resposta = { status: number; cabecalhos: IncomingHttpHeaders; texto: string }
function pedir(caminho: string, opcoes: { metodo?: string; corpo?: unknown; cabecalhos?: Record<string, string>; semOrigem?: boolean } = {}) {
  const corpo = opcoes.corpo === undefined ? undefined : typeof opcoes.corpo === 'string' ? opcoes.corpo : JSON.stringify(opcoes.corpo)
  let pedido!: ReturnType<typeof request>
  const resposta = new Promise<Resposta>((pronto, falhou) => {
    pedido = request(
      {
        host: '127.0.0.1',
        port: porta,
        path: caminho,
        method: opcoes.metodo ?? (corpo === undefined ? 'GET' : 'POST'),
        // Como o navegador: todo pedido com corpo leva a origem do site.
        headers: {
          ...(corpo === undefined ? {} : { 'content-type': 'application/json', ...(opcoes.semOrigem ? {} : { origin: 'http://localhost:5173' }) }),
          // O Node não diz o tamanho do corpo num DELETE; o navegador diz.
          ...(corpo === undefined ? {} : { 'content-length': String(Buffer.byteLength(corpo)) }),
          ...opcoes.cabecalhos,
        },
      },
      (r) => {
        let texto = ''
        r.setEncoding('utf8')
        r.on('data', (t) => (texto += t))
        r.on('end', () => pronto({ status: r.statusCode!, cabecalhos: r.headers, texto }))
      },
    )
    pedido.on('error', falhou)
    pedido.end(corpo)
  })
  return Object.assign(resposta, { desistir: () => pedido.destroy() })
}
const json = async (p: Promise<Resposta>) => JSON.parse((await p).texto)
const linhas = async (p: Promise<Resposta>) => (await p).texto.trim().split('\n').map((l) => JSON.parse(l))

beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'hub-app-'))
  conexoes = criarConexoes(join(pasta, 'config'), { claude: vi.fn(async () => {}), openai: vi.fn(async () => {}) })
  vi.spyOn(conexoes, 'chamarAtiva').mockResolvedValue(chamador)
})
afterEach(async () => {
  servidor.closeAllConnections()
  await new Promise((pronto) => servidor.close(pronto))
  await rm(pasta, { recursive: true, force: true })
  vi.restoreAllMocks()
})

describe('quem pode pedir', () => {
  it.each([
    ['Host de outro nome (DNS rebinding)', { host: 'hub.outro.com' }],
    ['Host em outra porta', { host: 'localhost:9999' }],
    ['Origin de outro site', { origin: 'https://outro.com' }],
    ['Origin nula', { origin: 'null' }],
    ['Origin de outra porta local', { origin: 'http://localhost:9999' }],
  ])('%s: 403', async (_, cabecalhos) => {
    await abrir()
    expect((await pedir('/api/conexoes', { cabecalhos })).status).toBe(403)
    expect((await pedir('/api/aula', { corpo: { legenda }, cabecalhos })).status).toBe(403)
  })

  it('aceita o próprio servidor e o site em desenvolvimento, sem cabeçalhos CORS', async () => {
    await abrir()
    const casos: Record<string, string>[] = [
      { host: `localhost:${porta}`, origin: `http://localhost:${porta}` },
      { origin: 'http://localhost:5173' },
      { origin: 'http://127.0.0.1:5173' },
    ]
    for (const cabecalhos of casos) {
      const r = await pedir('/api/conexoes', { cabecalhos })
      expect(r.status).toBe(200)
      expect(Object.keys(r.cabecalhos).filter((c) => c.startsWith('access-control'))).toEqual([])
    }
  })

  it.each(['/api/aula', '/API/Aula/', '/api/conexoes/remover', '/api/conexoes/chave'])('POST %s sem Origin: 403', async (caminho) => {
    const gerarAula = vi.fn()
    await abrir({ gerarAula })
    expect((await pedir(caminho, { corpo: { legenda, provedor: 'claude' }, semOrigem: true })).status).toBe(403)
    expect(conexoes.chamarAtiva).not.toHaveBeenCalled()
    // Ler o estado continua valendo sem Origin.
    expect((await pedir('/api/conexoes')).status).toBe(200)
  })

  it('pedido que muda algo precisa ser JSON', async () => {
    await abrir()
    const r = await pedir('/api/conexoes/remover', { corpo: 'provedor=claude', cabecalhos: { 'content-type': 'application/x-www-form-urlencoded' } })
    expect(r.status).toBe(415)
    expect((await pedir('/api/conexoes', { metodo: 'OPTIONS' })).cabecalhos['access-control-allow-origin']).toBeUndefined()
  })

  it('corpo acima de 2 MB: 413; JSON quebrado: 400, sem repetir o corpo', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await abrir()
    expect((await pedir('/api/legenda', { corpo: { url: 'a'.repeat(2_100_000) } })).status).toBe(413)
    const r = await pedir('/api/conexoes/chave', { corpo: `{"chave":"${CHAVE}"` })
    expect(r.status).toBe(400)
    expect(r.texto + aviso.mock.calls.flat().join(' ')).not.toContain('SEGREDO')
  })

  it('rota que não existe: 404 em JSON', async () => {
    await abrir()
    expect((await pedir('/api/nada')).status).toBe(404)
  })
})

describe('legenda e transcrição', () => {
  it('devolve o que a leitura devolver', async () => {
    const lerLegenda = vi.fn(async () => ({ ok: false as const, erro: 'link-invalido' as const }))
    await abrir({ lerLegenda })
    expect(await json(pedir('/api/legenda', { corpo: { url: 'oi' } }))).toEqual({ ok: false, erro: 'link-invalido' })
    expect(lerLegenda).toHaveBeenCalledWith('oi')
  })

  it('link sem texto é pedido inválido', async () => {
    await abrir()
    expect((await pedir('/api/legenda', { corpo: {} })).status).toBe(400)
    expect((await pedir('/api/transcricao', { corpo: { url: 'x' } })).status).toBe(400)
  })

  it('vídeo bloqueado: avisa e não gera aula', async () => {
    const gerar = gerarControlado()
    const bloqueado = async () => ({ ok: false as const, erro: 'video-bloqueado' as const })
    await abrir({ conferirVideo: bloqueado, lerLegenda: bloqueado, gerarAula: gerar.gerarAula })
    expect(await json(pedir('/api/legenda', { corpo: { url: 'u' } }))).toMatchObject({ erro: 'video-bloqueado' })
    expect(await json(pedir('/api/transcricao', { corpo: { url: 'u', texto: 'oi' } }))).toMatchObject({ erro: 'video-bloqueado' })
    expect(gerar.gerarAula).not.toHaveBeenCalled()
  })

  it('transcrição colada vira legenda', async () => {
    await abrir({ conferirVideo: async () => ({ ok: true, valor: { videoId: 'abcdefghijk', titulo: 'T' } }) })
    expect(await json(pedir('/api/transcricao', { corpo: { url: 'u', texto: '0:05 olá\n0:09 tchau' } }))).toEqual({
      ok: true,
      valor: {
        videoId: 'abcdefghijk',
        titulo: 'T',
        duracao: null,
        idioma: 'desconhecido',
        temTempos: true,
        falas: [{ inicio: 5, texto: 'olá' }, { inicio: 9, texto: 'tchau' }],
      },
    })
    expect(await json(pedir('/api/transcricao', { corpo: { url: 'u', texto: '  ' } }))).toEqual({ ok: false, erro: 'sem-legenda' })
  })
})

describe('/api/aula', () => {
  it.each([
    ['fora do formato', { videoId: 'x' }, 400, 'legenda-invalida'],
    ['sem falas', { ...legenda, falas: [] }, 400, 'legenda-invalida'],
    ['longa demais', { ...legenda, falas: [{ inicio: 0, texto: 'a'.repeat(500_000) }] }, 413, 'legenda-longa'],
  ])('legenda %s é recusada sem chamar a IA', async (_, ruim, status, erro) => {
    const gerar = gerarControlado()
    await abrir({ gerarAula: gerar.gerarAula })
    const r = await pedir('/api/aula', { corpo: { legenda: ruim } })
    expect([r.status, JSON.parse(r.texto).erro]).toEqual([status, erro])
    expect(gerar.gerarAula).not.toHaveBeenCalled()
  })

  it('leva ao gerador o acervo e se é para refazer', async () => {
    const recebidos: unknown[] = []
    await abrir({
      gerarAula: async (...args) => {
        recebidos.push(args[5])
        return pronta
      },
    })
    await pedir('/api/aula', { corpo: { legenda } })
    await pedir('/api/aula', { corpo: { legenda, refazer: true } })
    expect(recebidos).toMatchObject([{ refazer: false }, { refazer: true }])
    expect(recebidos[0]).toHaveProperty('acervo')
  })

  it('sem conexão ativa não chama nada', async () => {
    const gerar = gerarControlado()
    vi.mocked(conexoes.chamarAtiva).mockResolvedValue(null)
    await abrir({ gerarAula: gerar.gerarAula })
    expect(await linhas(pedir('/api/aula', { corpo: { legenda } }))).toEqual([{ erro: 'sem-conexao' }])
    expect(gerar.gerarAula).not.toHaveBeenCalled()
  })

  it('emite as etapas e a aula, nessa ordem, com tokens e custo', async () => {
    await abrir({
      gerarAula: async (_, aoAvancar) => {
        aoAvancar('assuntos')
        aoAvancar('diagramas')
        return pronta
      },
    })
    const r = pedir('/api/aula', { corpo: { legenda } })
    expect((await r).cabecalhos['content-type']).toContain('application/x-ndjson')
    expect(await linhas(r)).toEqual([
      { etapa: 'assuntos' },
      { etapa: 'diagramas' },
      { aula: aulaParada, uso, custo: (1000 * 4 + 2000 * 20) / 1e6 },
    ])
  })

  it('a chamada curta entra no custo, e a falta de artigos é avisada', async () => {
    const gerarAula = vi.fn(async () => ({
      ...pronta,
      curto: { modelo: 'claude-haiku-5-5', uso: { entrada: 10_000, saida: 100 } },
      semArtigos: true as const,
    }))
    await abrir({ gerarAula })
    expect(await linhas(pedir('/api/aula', { corpo: { legenda } }))).toEqual([
      { aula: aulaParada, uso: { entrada: 11_000, saida: 2100 }, custo: (1000 * 4 + 2000 * 20 + 10_000 * 0.1 + 100 * 0.5) / 1e6, semArtigos: true },
    ])
  })

  it('a falha da IA vai na última linha, com o que se gastou', async () => {
    await abrir({ gerarAula: async () => ({ ok: false, erro: 'recusada', uso }) })
    expect(await linhas(pedir('/api/aula', { corpo: { legenda } }))).toEqual([{ erro: 'recusada', uso, custo: 0.044 }])
  })

  it('erro inesperado vira indisponivel, sem registrar a mensagem', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await abrir({ gerarAula: vi.fn(async () => Promise.reject(new TypeError(`SEGREDO ${CHAVE}`))) })
    expect(await linhas(pedir('/api/aula', { corpo: { legenda } }))).toEqual([{ erro: 'indisponivel' }])
    expect(aviso.mock.calls.flat().join(' ')).toContain('TypeError')
    expect(aviso.mock.calls.flat().join(' ')).not.toContain('SEGREDO')
  })

  it('rota que quebra responde 500 sem repetir nem registrar a mensagem', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(conexoes, 'listar').mockRejectedValue(new TypeError(`SEGREDO ${CHAVE}`))
    await abrir()
    const r = await pedir('/api/conexoes')
    expect([r.status, JSON.parse(r.texto).erro]).toEqual([500, 'falha'])
    expect(aviso.mock.calls.flat().join(' ')).toContain('TypeError')
    expect(r.texto + aviso.mock.calls.flat().join(' ')).not.toContain('SEGREDO')
  })

  it('quem sai enquanto a conexão ainda é lida não chama a IA', async () => {
    let entregar!: (c: Chamador) => void
    const lida = new Promise<Chamador>((r) => (entregar = r))
    vi.mocked(conexoes.chamarAtiva).mockReturnValue(lida)
    const gerarAula = vi.fn()
    await abrir({ gerarAula })
    const pedido = pedir('/api/aula', { corpo: { legenda } })
    pedido.catch(() => {})
    await vi.waitFor(() => expect(conexoes.chamarAtiva).toHaveBeenCalled())
    pedido.desistir()
    await vi.waitFor(async () => expect(await new Promise((r) => servidor.getConnections((_, n) => r(n)))).toBe(0))
    entregar(chamador)
    await lida
    await new Promise((r) => setImmediate(r))
    expect(gerarAula).not.toHaveBeenCalled()
  })

  it('a mesma aula pedida duas vezes ao mesmo tempo chama a IA uma vez', async () => {
    const gerar = gerarControlado()
    await abrir({ gerarAula: gerar.gerarAula })
    const primeira = pedir('/api/aula', { corpo: { legenda } })
    await vi.waitFor(() => expect(gerar.pedidos).toHaveLength(1))
    const segunda = pedir('/api/aula', { corpo: { legenda } })
    await vi.waitFor(() => expect(conexoes.chamarAtiva).toHaveBeenCalledTimes(2))
    await new Promise((r) => setTimeout(r, 20))
    gerar.pedidos[0]!.terminar()
    for (const r of [primeira, segunda])
      expect((await linhas(r)).map((l) => Object.keys(l)[0])).toEqual(['etapa', 'aula'])
    expect(gerar.gerarAula).toHaveBeenCalledTimes(1)

    // Terminada, um novo pedido gera de novo.
    const terceira = pedir('/api/aula', { corpo: { legenda } })
    await vi.waitFor(() => expect(gerar.pedidos).toHaveLength(2))
    gerar.pedidos[1]!.terminar()
    await terceira
  })

  const cancelar = (pedido: string) => pedir('/api/aula/cancelar', { corpo: { pedido } })

  it('sair da tela não interrompe: a aula paga termina, e quem volta acompanha a mesma', async () => {
    const gerar = gerarControlado()
    await abrir({ gerarAula: gerar.gerarAula })
    const primeira = pedir('/api/aula', { corpo: { legenda, pedido: 'a' } })
    primeira.catch(() => {})
    await vi.waitFor(() => expect(gerar.pedidos).toHaveLength(1))
    primeira.desistir()
    await new Promise((r) => setTimeout(r, 50))
    expect(gerar.pedidos[0]!.sinal.aborted).toBe(false)

    const volta = pedir('/api/aula', { corpo: { legenda, pedido: 'b' } })
    await vi.waitFor(() => expect(conexoes.chamarAtiva).toHaveBeenCalledTimes(2))
    await new Promise((r) => setTimeout(r, 20))
    gerar.pedidos[0]!.terminar()
    expect((await linhas(volta)).at(-1)).toHaveProperty('aula')
    expect(gerar.gerarAula).toHaveBeenCalledTimes(1)
  })

  it('só o "Cancelar" interrompe; com outro na tela, a geração continua', async () => {
    const gerar = gerarControlado()
    await abrir({ gerarAula: gerar.gerarAula })
    const primeira = pedir('/api/aula', { corpo: { legenda, pedido: 'a' } })
    primeira.catch(() => {})
    await vi.waitFor(() => expect(gerar.pedidos).toHaveLength(1))
    const segunda = pedir('/api/aula', { corpo: { legenda, pedido: 'b' } })
    segunda.catch(() => {})
    await vi.waitFor(() => expect(conexoes.chamarAtiva).toHaveBeenCalledTimes(2))
    await new Promise((r) => setTimeout(r, 20))

    await cancelar('a')
    await new Promise((r) => setTimeout(r, 50))
    expect(gerar.pedidos[0]!.sinal.aborted).toBe(false)
    await cancelar('b')
    await vi.waitFor(() => expect(gerar.pedidos[0]!.sinal.aborted).toBe(true))

    // A geração interrompida não serve a quem chega depois.
    const nova = pedir('/api/aula', { corpo: { legenda } })
    await vi.waitFor(() => expect(gerar.pedidos).toHaveLength(2))
    gerar.pedidos[0]!.terminar({ ok: false, erro: 'indisponivel', uso })
    gerar.pedidos[1]!.terminar()
    expect((await linhas(nova)).at(-1)).toHaveProperty('aula')
  })
})

describe('a aula que já está guardada', () => {
  const ativa = { provedor: 'claude' as const, modo: 'chave' as const, final: 'AAAA', ativa: true }
  const acervo = (tem: boolean) => ({ temAula: vi.fn(async () => tem), aulaPronta: vi.fn(async () => (tem ? aulaParada : null)) }) as never
  const perguntar = async (corpo: unknown) => JSON.parse((await pedir('/api/aula/guardada', { corpo })).texto)

  it('diz antes do clique, lendo a legenda só quando há aula daquele vídeo', async () => {
    vi.spyOn(conexoes, 'listar').mockResolvedValue([ativa])
    const lerLegenda = vi.fn(async () => ({ ok: true as const, valor: legenda }))
    await abrir({ acervo: acervo(true), lerLegenda })
    expect(await perguntar({ videoId: legenda.videoId })).toEqual({ estado: 'guardada' })
    expect(lerLegenda).toHaveBeenCalledTimes(1)
  })

  it('sem aula daquele vídeo não lê nada', async () => {
    vi.spyOn(conexoes, 'listar').mockResolvedValue([ativa])
    const lerLegenda = vi.fn()
    await abrir({ acervo: acervo(false), lerLegenda })
    expect(await perguntar({ videoId: legenda.videoId })).toEqual({ estado: 'nova' })
    expect(lerLegenda).not.toHaveBeenCalled()
  })

  it('com a legenda na mão (colada ou já lida), confere essa', async () => {
    vi.spyOn(conexoes, 'listar').mockResolvedValue([ativa])
    const lerLegenda = vi.fn()
    await abrir({ acervo: acervo(true), lerLegenda })
    expect(await perguntar({ videoId: legenda.videoId, legenda })).toEqual({ estado: 'guardada' })
    expect(lerLegenda).not.toHaveBeenCalled()
  })

  it('a que está sendo preparada é dita; o cancelar e a consulta exigem a origem do site', async () => {
    const gerar = gerarControlado()
    await abrir({ gerarAula: gerar.gerarAula, acervo: acervo(false) })
    const primeira = pedir('/api/aula', { corpo: { legenda, pedido: 'a' } })
    await vi.waitFor(() => expect(gerar.pedidos).toHaveLength(1))
    expect(await perguntar({ videoId: legenda.videoId })).toEqual({ estado: 'andando' })
    for (const caminho of ['/api/aula/guardada', '/api/aula/cancelar'])
      expect((await pedir(caminho, { corpo: { videoId: legenda.videoId, pedido: 'a' }, semOrigem: true })).status).toBe(403)
    expect((await perguntar({ videoId: '../x' })).erro).toBe('pedido-invalido')
    gerar.pedidos[0]!.terminar()
    await primeira
  })
})

describe('conexões', () => {
  it('salva, lista, ativa, testa, usa o login e remove, sem nunca devolver a chave', async () => {
    await abrir()
    const textos: string[] = []
    const enviar = async (rota: string, corpo: object) => {
      const r = await pedir(`/api/conexoes/${rota}`, { corpo })
      textos.push(r.texto)
      return JSON.parse(r.texto)
    }
    expect(await enviar('chave', { provedor: 'claude', chave: CHAVE })).toEqual({
      ok: true,
      valor: [{ provedor: 'claude', modo: 'chave', final: 'AAAA', ativa: true }],
    })
    await enviar('chave', { provedor: 'openai', chave: 'sk-proj-SEGREDO-openai-BBBB' })
    expect((await enviar('ativar', { provedor: 'openai' })).valor[1].ativa).toBe(true)
    expect(await enviar('testar', { provedor: 'openai' })).toEqual({ ok: true, valor: null })
    expect((await enviar('login', { provedor: 'claude' })).valor[0]).toMatchObject({ modo: 'login', final: null })
    expect((await enviar('remover', { provedor: 'openai' })).valor).toHaveLength(1)
    expect(await json(pedir('/api/conexoes'))).toHaveLength(1)
    expect(textos.join()).not.toContain('SEGREDO')
  })

  it.each([
    ['chave', { provedor: 'openai', chave: CHAVE }, 'chave-invalida'],
    ['chave', { provedor: 'outro', chave: CHAVE }, 'pedido-invalido'],
    ['chave', { provedor: 'claude' }, 'pedido-invalido'],
    ['login', { provedor: 'openai' }, 'pedido-invalido'],
    ['ativar', { provedor: 'openai' }, 'sem-conexao'],
  ])('%s com %o: 400 %s, sem a chave na resposta', async (rota, corpo, erro) => {
    await abrir()
    const r = await pedir(`/api/conexoes/${rota}`, { corpo })
    expect([r.status, JSON.parse(r.texto).erro]).toEqual([400, erro])
    expect(r.texto).not.toContain('SEGREDO')
  })
})

describe('o site construído', () => {
  it('serve os arquivos e devolve o index.html para as páginas', async () => {
    const site = join(pasta, 'dist')
    await (await import('node:fs/promises')).mkdir(site)
    await writeFile(join(site, 'index.html'), '<p>inicio</p>')
    await writeFile(join(site, 'a.js'), '1')
    await abrir({ site })
    expect((await pedir('/assistir/abcdefghijk')).texto).toBe('<p>inicio</p>')
    expect((await pedir('/a.js')).texto).toBe('1')
    expect((await pedir('/api/nada')).status).toBe(404)
    expect((await pedir('/', { cabecalhos: { host: 'outro.com' } })).status).toBe(403)
  })
})

describe('/api/video', () => {
  it('devolve o título, sem ler legenda nem gerar', async () => {
    const conferirVideo = vi.fn(async () => ({ ok: true as const, valor: { videoId: 'abcdefghijk', titulo: 'T' } }))
    await abrir({ conferirVideo })
    const resposta = await pedir('/api/video', { corpo: { url: 'https://youtu.be/abcdefghijk' } })
    expect(JSON.parse(resposta.texto)).toEqual({ ok: true, valor: { videoId: 'abcdefghijk', titulo: 'T' } })
    expect((await pedir('/api/video', { corpo: {} })).status).toBe(400)
  })
})

describe('pesquisa', () => {
  const YOUTUBE = 'AIzaSEGREDO-youtube-0123456789WXYZ'
  const tema = {
    id: 'abc123',
    titulo: 'Fotossíntese',
    materia: 'biologia' as const,
    resumo: 'A planta usa a luz.',
    etiquetas: [],
    palavras: [],
    outroJeito: { curioso: 'curto', estudante: 'longo' },
    naVidaReal: null,
    diagrama: { curioso: null, estudante: null },
    cartoes: [],
    termos: [],
    videoId: 'aaaaaaaaaaa',
  }
  const acervo = () => ({ buscar: vi.fn(async () => [tema]), guardar: vi.fn(), aulaPronta: vi.fn(), guardarAula: vi.fn(), registrarUso: vi.fn(), esquecerVideo: vi.fn(), respostaGuardada: vi.fn(), guardarResposta: vi.fn(), explicacaoGuardada: vi.fn(), guardarExplicacao: vi.fn(), temAula: vi.fn(), respostasSalvas: vi.fn(async () => []) })

  it('a chave do YouTube é guardada e nunca volta', async () => {
    await abrir()
    const guardar = await pedir('/api/conexoes/youtube', { metodo: 'PUT', corpo: { chave: YOUTUBE } })
    expect(guardar.status).toBe(200)
    const ler = await pedir('/api/conexoes/youtube')
    expect(JSON.parse(ler.texto)).toEqual({ final: 'WXYZ' })
    expect(guardar.texto + ler.texto).not.toContain('SEGREDO')
    expect((await pedir('/api/conexoes/youtube', { metodo: 'DELETE', corpo: {} })).status).toBe(200)
    expect(JSON.parse((await pedir('/api/conexoes/youtube')).texto)).toEqual({ final: null })
  })

  it('guardar e apagar a chave exigem a origem do site; chave ruim é recusada', async () => {
    await abrir()
    expect((await pedir('/api/conexoes/youtube', { metodo: 'PUT', corpo: { chave: YOUTUBE }, semOrigem: true })).status).toBe(403)
    expect((await pedir('/api/conexoes/youtube', { metodo: 'DELETE', corpo: {}, semOrigem: true })).status).toBe(403)
    const ruim = await pedir('/api/conexoes/youtube', { metodo: 'PUT', corpo: { chave: 'curta' } })
    expect([ruim.status, JSON.parse(ruim.texto).erro]).toEqual([400, 'chave-invalida'])
  })

  it('no hub: o que o acervo tem sobre o assunto, sem material interno', async () => {
    const a = acervo()
    await abrir({ acervo: a })
    const r = await pedir('/api/pesquisa/hub?q=fotoss%C3%ADntese', { semOrigem: true })
    expect(a.buscar).toHaveBeenCalledWith('fotossíntese', 12)
    expect(JSON.parse(r.texto)).toEqual({
      ok: true,
      valor: [{ id: 'abc123', titulo: 'Fotossíntese', materia: tema.materia, texto: tema.outroJeito, termos: [], videoId: 'aaaaaaaaaaa' }],
    })
  })

  it('vídeos: sem chave avisa e não busca; com chave, busca com ela sem devolvê-la', async () => {
    const buscarVideos = vi.fn(async () => ({ ok: true as const, valor: [] }))
    await abrir({ buscarVideos })
    expect(JSON.parse((await pedir('/api/pesquisa/videos?q=ciclo')).texto)).toEqual({ ok: false, erro: 'sem-chave' })
    expect(buscarVideos).not.toHaveBeenCalled()
    await pedir('/api/conexoes/youtube', { metodo: 'PUT', corpo: { chave: YOUTUBE } })
    const r = await pedir('/api/pesquisa/videos?q=ciclo')
    expect(buscarVideos).toHaveBeenCalledWith('ciclo', YOUTUBE)
    expect(r.texto).not.toContain('SEGREDO')
  })

  it('outro site não consegue gastar a cota com um GET, e pergunta vazia ou enorme é recusada', async () => {
    const buscarVideos = vi.fn(async () => ({ ok: true as const, valor: [] }))
    await abrir({ buscarVideos })
    expect((await pedir('/api/pesquisa/videos?q=x', { cabecalhos: { 'sec-fetch-site': 'cross-site' } })).status).toBe(403)
    for (const q of ['', '%20%20', 'a'.repeat(301)]) expect((await pedir(`/api/pesquisa/videos?q=${q}`)).status).toBe(400)
    expect((await pedir('/api/pesquisa/videos?q=a&q=b')).status).toBe(400)
  })
})

describe('pesquisa de artigos', () => {
  const artigo = { id: 'a', titulo: 'Fotossíntese', revista: 'R', ano: 2024, url: 'https://doi.org/10.1/x', tipo: 'revisao' as const, gratuito: true }
  const achar = () => vi.fn(async () => ({ ok: true as const, valor: [{ ...artigo, resumo: 'RESUMO LONGO', doi: '10.1/x', citacoes: 3 }] }))

  it('busca a pergunta em português, sem as palavras de pergunta, no OpenAlex e no Europe PMC, e não manda o resumo', async () => {
    const buscarArtigos = achar()
    await abrir({ buscarArtigos })
    const r = await pedir(`/api/pesquisa/artigos?q=${encodeURIComponent('O que é a fotossíntese?')}`)
    expect(buscarArtigos).toHaveBeenCalledWith({ pt: 'fotossíntese', en: 'fotossíntese' }, 10)
    expect(JSON.parse(r.texto)).toEqual({ ok: true, valor: [{ ...artigo, temResumo: true }] })
  })

  it.each([
    ['como funciona a inflação', 'inflação'],
    ['Revolução Francesa', 'Revolução Francesa'],
    ['o que é', 'o que é'],
  ])('%s vira %s', async (q, termo) => {
    const buscarArtigos = achar()
    await abrir({ buscarArtigos })
    await pedir(`/api/pesquisa/artigos?q=${encodeURIComponent(q)}`)
    expect(buscarArtigos.mock.calls[0]).toEqual([{ pt: termo, en: termo }, 10])
  })

  it('base fora do ar vira erro da parte; outro site não busca', async () => {
    const buscarArtigos = vi.fn(async () => ({ ok: false as const, erro: 'limite' as const }))
    await abrir({ buscarArtigos })
    expect(JSON.parse((await pedir('/api/pesquisa/artigos?q=x')).texto)).toEqual({ ok: false, erro: 'limite' })
    expect((await pedir('/api/pesquisa/artigos?q=x', { cabecalhos: { 'sec-fetch-site': 'cross-site' } })).status).toBe(403)
    expect(buscarArtigos).toHaveBeenCalledTimes(1)
  })
})

describe('esquecer um vídeo no acervo', () => {
  const acervo = () => ({ buscar: vi.fn(), guardar: vi.fn(), aulaPronta: vi.fn(), guardarAula: vi.fn(), registrarUso: vi.fn(), esquecerVideo: vi.fn(async () => {}), respostaGuardada: vi.fn(), guardarResposta: vi.fn(), explicacaoGuardada: vi.fn(), guardarExplicacao: vi.fn(), temAula: vi.fn(), respostasSalvas: vi.fn(async () => []) })

  it('só o próprio site pede, e só com um id de vídeo', async () => {
    const a = acervo()
    await abrir({ acervo: a })
    expect((await pedir('/api/acervo/abcdefghijk', { metodo: 'DELETE', corpo: {} })).status).toBe(200)
    expect(a.esquecerVideo).toHaveBeenCalledWith('abcdefghijk')
    expect((await pedir('/api/acervo/abcdefghijk', { metodo: 'DELETE', corpo: {}, semOrigem: true })).status).toBe(403)
    expect((await pedir('/api/acervo/..%2F..', { metodo: 'DELETE', corpo: {} })).status).toBe(400)
    expect(a.esquecerVideo).toHaveBeenCalledTimes(1)
  })
})

describe('POST /api/pergunta', () => {
  const corpo = { pergunta: 'o que é juro?', contexto: null }
  const respostaDaIa = JSON.stringify({
    titulo: 'Juro', materia: 'matematica', explicacao: { curioso: 'a', estudante: 'b' },
    diagrama: { curioso: null, estudante: null }, glossario: [], cartoes: [], artigoIds: [], fontesUsadas: [], emergencia: 'nenhuma',
  })
  let pastaDoAcervo: string
  const perguntarFalso = vi.fn(async () => ({ stopReason: 'end_turn', texto: respostaDaIa, uso: { entrada: 1000, saida: 2000 }, paginas: [], buscas: 2 }))

  beforeEach(async () => {
    perguntarFalso.mockClear()
    pastaDoAcervo = await mkdtemp(join(tmpdir(), 'hub-pergunta-'))
  })
  afterEach(() => rm(pastaDoAcervo, { recursive: true, force: true }))

  const subir = () =>
    abrir({
      acervo: criarAcervo(pastaDoAcervo, 'v1'),
      buscarArtigos: async () => ({ ok: true, valor: [] }),
      conexoes: { ...conexoes, chamarAtiva: async () => Object.assign(vi.fn(), { modelo: 'claude-opus-5-6', provedor: 'claude' as const, perguntar: perguntarFalso }) as never },
    })

  it('responde e informa o custo, com as buscas; a repetida sai de graça', async () => {
    await subir()
    const primeira = JSON.parse((await pedir('/api/pergunta', { corpo })).texto)
    expect(primeira).toMatchObject({ ok: true, valor: { origem: 'ia' } })
    expect(primeira.custo).toBeCloseTo((1000 * 4 + 2000 * 20) / 1e6 + 0.02)
    const segunda = JSON.parse((await pedir('/api/pergunta', { corpo })).texto)
    expect(segunda.valor.reaproveitada).toBe(true)
    expect(segunda.custo).toBeUndefined()
    expect(perguntarFalso).toHaveBeenCalledTimes(1)
  })

  it('a resposta paga aparece em "No seu hub" e é oferecida a quem pergunta parecido', async () => {
    await subir()
    await pedir('/api/pergunta', { corpo: { pergunta: 'como funciona o juro composto?', contexto: null } })
    const ler = async (caminho: string) => JSON.parse((await pedir(caminho)).texto).valor
    const noHub = await ler('/api/pesquisa/hub?q=juro')
    expect(noHub.at(-1)).toMatchObject({ tipo: 'resposta', pergunta: 'como funciona o juro composto?', resposta: { origem: 'ia' } })
    expect(Date.parse(noHub.at(-1).guardadaEm)).toBeGreaterThan(0)

    expect(await ler('/api/respostas')).toEqual([expect.objectContaining({ pergunta: 'como funciona o juro composto?' })])
    expect((await pedir('/api/respostas', { cabecalhos: { 'sec-fetch-site': 'cross-site' } })).status).toBe(403)

    // Um pedido de ajuda nunca entra em lista nenhuma.
    await pedir('/api/pergunta', { corpo: { pergunta: 'quero me matar', contexto: null } })
    expect(await ler('/api/respostas')).toHaveLength(1)
  })

  it.each([
    [{ pergunta: '  ', contexto: null }],
    [{ pergunta: 'x'.repeat(501), contexto: null }],
    [{ pergunta: 'x', contexto: { videoId: '../../x', cenaId: null } }],
    [{ contexto: null }],
  ])('recusa %#', async (invalido) => {
    await subir()
    expect((await pedir('/api/pergunta', { corpo: invalido })).status).toBe(400)
    expect(perguntarFalso).not.toHaveBeenCalled()
  })

  it('exige a origem do site', async () => {
    await subir()
    expect((await pedir('/api/pergunta', { corpo, semOrigem: true })).status).toBe(403)
  })
})

describe('POST /api/artigo/entender', () => {
  const artigo = { id: 'x', titulo: 'T', revista: 'R', ano: 2024, url: 'https://doi.org/10.1/x', tipo: 'estudo', resumo: 'RESUMO SECRETO', doi: null, gratuito: true, citacoes: 0 }
  const explicado = JSON.stringify({ titulo: 'T em português', materia: 'biologia', estudado: 'a', encontrado: 'b', limitacoes: '' })
  const explicar = vi.fn(async (_p: string) => ({ stopReason: 'end_turn', texto: explicado, uso: { entrada: 1000, saida: 2000 } }))
  let pastaDoAcervo: string
  beforeEach(async () => (pastaDoAcervo = await mkdtemp(join(tmpdir(), 'hub-artigo-'))))
  afterEach(() => rm(pastaDoAcervo, { recursive: true, force: true }))
  const subir = (conectada = true) =>
    abrir({
      acervo: criarAcervo(pastaDoAcervo, 'v1'),
      buscarArtigos: async () => ({ ok: true, valor: [artigo, { ...artigo, id: 'y', url: 'https://doi.org/10.1/y', resumo: '' }] as never }),
      conexoes: { ...conexoes, chamarAtiva: async () => (conectada ? (Object.assign(vi.fn(), { modelo: 'claude-opus-5-6', provedor: 'claude' as const, explicar }) as never) : null) },
    })
  const entender = async (url: string, extra: object = {}) => pedir('/api/artigo/entender', { corpo: { url }, ...extra })

  it('só explica um artigo que a busca trouxe, com o resumo guardado no servidor', async () => {
    explicar.mockClear()
    await subir()
    expect(JSON.parse((await entender(artigo.url)).texto)).toEqual({ ok: false, erro: 'artigo-desconhecido' })
    const lista = (await pedir('/api/pesquisa/artigos?q=sono')).texto
    expect(lista).not.toContain('RESUMO SECRETO')
    expect(JSON.parse(lista).valor.map((a: { temResumo: boolean }) => a.temResumo)).toEqual([true, false])
    const r = JSON.parse((await entender(artigo.url)).texto)
    expect(r).toMatchObject({ ok: true, valor: { titulo: 'T em português' } })
    expect(r.custo).toBeCloseTo((1000 * 4 + 2000 * 20) / 1e6)
    expect(explicar.mock.calls[0]![0]).toContain('RESUMO SECRETO')
    expect(JSON.parse((await entender('https://doi.org/10.1/y')).texto).ok).toBe(false)
    expect(explicar).toHaveBeenCalledTimes(1)
  })

  it('sem IA conectada avisa; sem a origem do site recusa', async () => {
    await subir(false)
    await pedir('/api/pesquisa/artigos?q=sono')
    expect(JSON.parse((await entender(artigo.url)).texto)).toEqual({ ok: false, erro: 'sem-conexao' })
    expect((await entender(artigo.url, { semOrigem: true })).status).toBe(403)
  })
})

describe('pesquisa com o aviso inteiro na tela', () => {
  it('não traz tema, vídeo nem artigo, e não manda a frase para fora', async () => {
    const buscarArtigos = vi.fn(async () => ({ ok: true as const, valor: [] }))
    const buscarVideos = vi.fn(async () => ({ ok: true as const, valor: [] }))
    const buscar = vi.fn(async () => [{ id: 'a', titulo: 't', outroJeito: {}, termos: [], videoId: 'bbbbbbbbbbb' }])
    await abrir({ buscarArtigos, buscarVideos, acervo: { buscar } as never, conexoes: { ...conexoes, chaveYoutube: async () => 'x' } })
    for (const rota of ['hub', 'videos', 'artigos']) {
      const r = await pedir(`/api/pesquisa/${rota}?q=${encodeURIComponent('quero me matar')}`)
      expect(JSON.parse(r.texto)).toEqual({ ok: true, valor: [] })
    }
    expect([buscarArtigos.mock.calls.length, buscarVideos.mock.calls.length, buscar.mock.calls.length]).toEqual([0, 0, 0])
  })
})

describe('o que foi pago não se perde nem é pago duas vezes', () => {
  const texto = JSON.stringify({
    titulo: 'Juro', materia: 'matematica', explicacao: { curioso: 'a', estudante: 'b' },
    diagrama: { curioso: null, estudante: null }, glossario: [], cartoes: [], artigoIds: [], fontesUsadas: [], emergencia: 'nenhuma',
  })
  const artigo = { id: 'x', titulo: 'T', revista: 'R', ano: 2024, url: 'https://doi.org/10.1/x', tipo: 'estudo', resumo: 'RESUMO', doi: null, gratuito: true, citacoes: 0 }
  const explicado = JSON.stringify({ titulo: 'T', materia: 'biologia', estudado: 'a', encontrado: 'b', limitacoes: '' })
  let pastaDoAcervo: string
  let soltar: (() => void)[]
  let sinais: AbortSignal[]
  let achados: object[]
  const esperar = <T>(valor: T, sinal?: AbortSignal) => {
    if (sinal) sinais.push(sinal)
    return new Promise<T>((pronto) => soltar.push(() => pronto(valor)))
  }
  const perguntarFalso = vi.fn((_p: unknown, s?: AbortSignal) => esperar({ stopReason: 'end_turn', texto, uso: { entrada: 1000, saida: 2000 }, paginas: [], buscas: 0 }, s))
  const explicar = vi.fn((_p: string, s?: AbortSignal) => esperar({ stopReason: 'end_turn', texto: explicado, uso: { entrada: 1000, saida: 2000 } }, s))

  beforeEach(async () => {
    soltar = []
    sinais = []
    achados = [artigo]
    perguntarFalso.mockClear()
    explicar.mockClear()
    pastaDoAcervo = await mkdtemp(join(tmpdir(), 'hub-pago-'))
    await abrir({
      acervo: criarAcervo(pastaDoAcervo, 'v1'),
      buscarArtigos: async () => ({ ok: true, valor: achados as never }),
      conexoes: { ...conexoes, chamarAtiva: async () => Object.assign(vi.fn(), { modelo: 'claude-opus-5-6', provedor: 'claude' as const, perguntar: perguntarFalso, explicar }) as never },
    })
  })
  afterEach(() => rm(pastaDoAcervo, { recursive: true, force: true }))

  const chegou = (n: number) => vi.waitFor(() => expect(soltar).toHaveLength(n))
  const perguntar = () => pedir('/api/pergunta', { corpo: { pergunta: 'o que é juro?', contexto: null } })
  const entender = () => pedir('/api/artigo/entender', { corpo: { url: artigo.url } })

  it('duas perguntas iguais ao mesmo tempo fazem uma chamada', async () => {
    const duas = [perguntar(), perguntar()]
    await chegou(1)
    await new Promise((r) => setTimeout(r, 50))
    soltar.forEach((s) => s())
    const [a, b] = (await Promise.all(duas)).map((r) => JSON.parse(r.texto))
    expect([a.ok, b.ok]).toEqual([true, true])
    expect(perguntarFalso).toHaveBeenCalledTimes(1)
    expect([a.custo, b.custo].filter(Boolean)).toHaveLength(1)
  })

  it('a mesma pergunta em outro momento, ou com outra aula, é outro pedido', async () => {
    const video = (titulo: string) => ({ legenda: { ...legenda, titulo }, aula: aulaParada })
    const em = (t: number, titulo = 'a') =>
      pedir('/api/pergunta', { corpo: { pergunta: 'por que?', contexto: { videoId: legenda.videoId, cenaId: null, t, video: video(titulo) } } })
    const tres = [em(10), em(100), em(10, 'b')]
    await chegou(3)
    soltar.forEach((s) => s())
    await Promise.all(tres)
  })

  const comId = (pedido: string, rota = '/api/pergunta') => pedir(rota, { corpo: { pergunta: 'o que é juro?', contexto: null, pedido } })

  it('perguntar de novo logo depois de cancelar começa um pedido novo', async () => {
    const uma = comId('a')
    await chegou(1)
    await comId('a', '/api/pergunta/cancelar')
    const outra = comId('b')
    await chegou(2)
    soltar.forEach((s) => s())
    expect(JSON.parse((await outra).texto).ok).toBe(true)
    await uma
    expect(sinais[1]!.aborted).toBe(false)
  })

  it('uma aba não cancela o pedido que a outra ainda espera', async () => {
    const duas = [comId('a'), comId('b')]
    await chegou(1)
    await new Promise((r) => setTimeout(r, 50))
    await comId('a', '/api/pergunta/cancelar')
    expect(sinais[0]!.aborted).toBe(false)
    await comId('b', '/api/pergunta/cancelar')
    expect(sinais[0]!.aborted).toBe(true)
    soltar.forEach((s) => s())
    await Promise.all(duas)
  })

  it('saiu da tela, perguntou de novo e cancelou: a chamada paga para', async () => {
    const primeira = comId('a')
    primeira.catch(() => {})
    await chegou(1)
    primeira.desistir()
    await new Promise((r) => setTimeout(r, 50))
    const segunda = comId('b')
    await new Promise((r) => setTimeout(r, 50))
    await comId('b', '/api/pergunta/cancelar')
    expect(sinais[0]!.aborted).toBe(true)
    soltar.forEach((s) => s())
    await segunda
  })

  it('o custo vai para um pedido que ainda está na tela', async () => {
    const primeira = comId('a')
    primeira.catch(() => {})
    await chegou(1)
    primeira.desistir()
    await new Promise((r) => setTimeout(r, 50))
    const segunda = comId('b')
    await new Promise((r) => setTimeout(r, 50))
    soltar.forEach((s) => s())
    expect(JSON.parse((await segunda).texto).custo).toBeGreaterThan(0)
  })

  it('cancelar de propósito interrompe a chamada', async () => {
    const uma = perguntar()
    await chegou(1)
    await pedir('/api/pergunta/cancelar', { corpo: { pergunta: 'o que é juro?', contexto: null } })
    expect(sinais[0]!.aborted).toBe(true)
    soltar.forEach((s) => s())
    await uma
  })

  it('o artigo explicado fica guardado, é pago uma vez e entra no registro de uso', async () => {
    await pedir('/api/pesquisa/artigos?q=sono')
    const duas = [entender(), entender()]
    await chegou(1)
    soltar.forEach((s) => s())
    await Promise.all(duas)
    const depois = JSON.parse((await entender()).texto)
    expect(depois).toMatchObject({ ok: true, valor: { titulo: 'T' } })
    expect(depois.custo).toBeUndefined()
    expect(explicar).toHaveBeenCalledTimes(1)
    const uso = (await readFile(join(pastaDoAcervo, 'uso.jsonl'), 'utf8')).trim().split('\n')
    expect(uso).toHaveLength(1)
    expect(JSON.parse(uso[0]!)).toMatchObject({ provedor: 'claude', ok: true, entrada: 1000, saida: 2000 })
  })

  it('uma cópia sem resumo não apaga a que tem', async () => {
    await pedir('/api/pesquisa/artigos?q=sono')
    achados = [{ ...artigo, resumo: '' }]
    await pedir('/api/pesquisa/artigos?q=memoria')
    const uma = entender()
    await chegou(1)
    soltar.forEach((s) => s())
    expect(JSON.parse((await uma).texto).ok).toBe(true)
  })
})

describe('entrar com ChatGPT pelas rotas', () => {
  const chatgpt = {
    comecar: vi.fn(async () => ({ url: 'https://auth.openai.com/api/accounts/authorize?state=x' })),
    situacao: () => 'esperando' as const,
    motivo: () => null,
    cancelar: vi.fn(async () => {}),
    conectada: async () => false,
    aviso: () => null,
    registrada: async () => false,
  }
  it('devolve o endereço e a situação; outro site não começa nem cancela', async () => {
    await abrir({ conexoes: { ...conexoes, chatgpt } })
    expect(JSON.parse((await pedir('/api/chatgpt/comecar', { corpo: {} })).texto).url).toContain('auth.openai.com')
    expect(JSON.parse((await pedir('/api/chatgpt')).texto)).toEqual({ situacao: 'esperando', motivo: null, conectada: false, registrada: false })
    const deFora = await pedir('/api/chatgpt/comecar', { corpo: {}, cabecalhos: { origin: 'https://exemplo.dev' } })
    expect(deFora.status).toBe(403)
    expect(chatgpt.comecar).toHaveBeenCalledTimes(1)
  })
})

describe('a dúvida leva o vídeo', () => {
  const legendaDoVideo = { videoId: 'abcdefghijk', titulo: 'VIDEO DA DUVIDA', duracao: 60, idioma: 'pt', temTempos: true, falas: [{ inicio: 1, texto: 'fala da legenda' }] }
  const perguntarFalso = vi.fn(async (_p: unknown) => ({ stopReason: 'refusal', texto: '', uso: { entrada: 1, saida: 1 }, paginas: [], buscas: 0 }))
  const subir = () =>
    abrir({
      acervo: { buscar: async () => [], respostaGuardada: async () => null, registrarUso: async () => {} } as never,
      buscarArtigos: async () => ({ ok: true, valor: [] }),
      conexoes: { ...conexoes, chamarAtiva: async () => Object.assign(vi.fn(), { modelo: 'x', provedor: 'claude' as const, perguntar: perguntarFalso }) as never },
    })
  const contexto = { videoId: 'abcdefghijk', cenaId: null, nivel: 'curioso', t: 1, video: { legenda: legendaDoVideo, aula: aulaParabola } }

  it('a aula e a legenda conferidas chegam à IA', async () => {
    await subir()
    await pedir('/api/pergunta', { corpo: { pergunta: 'resume', contexto } })
    expect(perguntarFalso.mock.calls[0]![0]).toMatchObject({ video: { legenda: { titulo: 'VIDEO DA DUVIDA' }, nivel: 'curioso', t: 1 } })
  })

  it.each([
    ['de outro vídeo', { ...contexto, videoId: 'zzzzzzzzzzz' }],
    ['fora do formato', { ...contexto, video: { legenda: legendaDoVideo, aula: { resumo: 'x' } } }],
    ['grande demais', { ...contexto, video: { aula: aulaParabola, legenda: { ...legendaDoVideo, falas: [{ inicio: 0, texto: 'x'.repeat(400_001) }] } } }],
  ])('%s é recusado', async (_nome, ruim) => {
    perguntarFalso.mockClear()
    await subir()
    expect((await pedir('/api/pergunta', { corpo: { pergunta: 'resume', contexto: ruim } })).status).toBe(400)
    expect(perguntarFalso).not.toHaveBeenCalled()
  })
})

describe('pedidos de outro site', () => {
  it('não leem o comando do login', async () => {
    await abrir()
    const r = await pedir('/api/conexoes/comando-do-login', { cabecalhos: { 'sec-fetch-site': 'cross-site' } })
    expect(r.status).toBe(403)
  })
})

describe('a entrada do ChatGPT pelas rotas', () => {
  const chatgpt = { comecar: vi.fn(async () => ({ url: 'https://exemplo' })), situacao: () => 'parado' as const, motivo: () => null, cancelar: async () => {}, conectada: async () => false, registrada: async () => true, aviso: () => 'guardado à parte' }
  const com = () => abrir({ conexoes: { ...conexoes, chatgpt, salvarChave: async () => ({ aviso: 'não confirmou' }), listar: async () => [] } })

  it('o estado não é lido de outro site, e leva o aviso do arquivo', async () => {
    await com()
    expect((await pedir('/api/chatgpt', { cabecalhos: { 'sec-fetch-site': 'cross-site' } })).status).toBe(403)
    expect(JSON.parse((await pedir('/api/chatgpt')).texto)).toMatchObject({ aviso: 'guardado à parte', registrada: true })
  })

  it('"outra conta" chega à entrada, e a chave colada leva o aviso da saída', async () => {
    await com()
    await pedir('/api/chatgpt/comecar', { corpo: { outraConta: true } })
    expect(chatgpt.comecar).toHaveBeenCalledWith({ outraConta: true })
    const r = JSON.parse((await pedir('/api/conexoes/chave', { corpo: { provedor: 'openai', chave: 'x' } })).texto)
    expect(r).toMatchObject({ ok: true, aviso: 'não confirmou' })
  })
})
