// As rotas do hub. Escuta só este computador, e só atende o próprio site.
import express, { type ErrorRequestHandler, type Request, type RequestHandler, type Response } from 'express'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import {
  LegendaSchema,
  AulaSchema,
  NivelSchema,
  ProvedorSchema,
  type ErroDoServidor,
  type Legenda,
  type LinhaDaAula,
  type Provedor,
} from '../shared/tipos'
import { avisoInteiro } from '../shared/emergencia'
import { entenderArtigo } from './artigo'
import { criarAcervo, criarAcervoVazio, type Acervo, type AcervoDeRespostas } from './acervo'
import { chaveDaPergunta, responder } from './responder'
import { sobre } from '../shared/parecidas'
import { semPergunta } from './etiquetas'
import { ChaveInvalida, criarConexoes, criarConexoesNuvem, SemConexao, type Chamador, type Conexoes } from './conexoes'
import { gerarAula as gerarComIA } from './gerar'
import { conferirVideo as conferirNoYoutube, lerLegenda as lerNoYoutube } from './legenda'
import { custoEmDolares, PRECO_DA_PESQUISA } from './provedores/modelos'
import { lerTranscricao } from './transcricao'
import { buscarVideos as buscarNoYoutube } from './videos'
import { buscarArtigos as buscarNasBases, type Artigo } from './artigos'
import { comandoDoLogin } from './comandoDoLogin'
import { homedir } from 'node:os'

const ContextoSchema = z
  .object({
    videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
    cenaId: z.string().max(100).nullable(),
    nivel: NivelSchema.optional(),
    t: z.number().nonnegative().nullable().optional(),
    video: z.object({ legenda: LegendaSchema, aula: AulaSchema }).optional(),
  })
  .refine((c) => !c.video || (c.video.legenda.videoId === c.videoId && !longa(c.video.legenda)))
  .nullable()

export type Dependencias = {
  conexoes?: Conexoes
  lerLegenda?: typeof lerNoYoutube
  conferirVideo?: typeof conferirNoYoutube
  gerarAula?: typeof gerarComIA
  acervo?: Acervo & AcervoDeRespostas
  buscarVideos?: typeof buscarNoYoutube
  buscarArtigos?: typeof buscarNasBases
  /** Pasta do site construído; nulo serve só a API. */
  site?: string | null
  /** Modo nuvem (Vercel): aceita o host do pedido e lê chaves dos cabeçalhos. */
  nuvem?: boolean
}

const ArtigoBodySchema = z.object({
  id: z.string().max(300),
  titulo: z.string().max(1000),
  revista: z.string().max(500).nullable().optional(),
  ano: z.number().int().nullable().optional(),
  url: z.string().url().max(2000),
  tipo: z.string().max(100).nullable().optional(),
  gratuito: z.boolean().optional(),
  resumo: z.string().max(20_000).nullable(),
})

/** O site em desenvolvimento (Vite), que repassa `/api` para cá. */
const PORTA_DO_VITE = 5173
const NOMES_LOCAIS = ['localhost', '127.0.0.1']
/** Uma legenda de muitas horas fica bem abaixo disto. */
const MAXIMO_DE_LETRAS = 400_000
const MAXIMO_DE_FALAS = 30_000
/** Quantos artigos de pesquisas recentes ficam à mão para "Entender este artigo". */
const MAXIMO_DE_CONHECIDOS = 300

const siteConstruido = () => {
  const pasta = fileURLToPath(new URL('../../dist', import.meta.url))
  return existsSync(join(pasta, 'index.html')) ? pasta : null
}

const recusar = (res: Response, status: number, erro: ErroDoServidor, mensagem?: string) =>
  void res.status(status).json({ ok: false, erro, mensagem })

const longa = (l: Legenda) =>
  l.falas.length > MAXIMO_DE_FALAS ||
  l.falas.reduce((soma, f) => soma + f.texto.length, l.titulo.length + l.idioma.length) > MAXIMO_DE_LETRAS

/** Um clique que ainda quer o que está sendo pago; `naTela` cai quando quem pediu sai. */
type Quem = { pedido: string; naTela: boolean }

/** Uma geração em andamento, que vários pedidos iguais podem acompanhar. */
type Geracao = {
  videoId: string
  linhas: LinhaDaAula[]
  ouvintes: Set<(linha: LinhaDaAula) => void>
  esperando: Quem[]
  parar: AbortController
}

export function criarApp(dep: Dependencias = {}) {
  const nuvem = dep.nuvem ?? Boolean(process.env.VERCEL)
  const {
    conexoes = nuvem ? criarConexoesNuvem({}) : criarConexoes(),
    lerLegenda = lerNoYoutube,
    conferirVideo = conferirNoYoutube,
    gerarAula = gerarComIA,
    acervo = nuvem ? criarAcervoVazio() : criarAcervo(),
    buscarVideos = buscarNoYoutube,
    buscarArtigos = buscarNasBases,
    site = dep.site === undefined ? (nuvem ? null : siteConstruido()) : dep.site,
  } = dep
  const conexoesDaReq = (req: Request): Conexoes => {
    if (!nuvem || dep.conexoes) return conexoes
    const cab = (nome: string) => {
      const v = req.headers[nome]
      return typeof v === 'string' && v.trim() ? v.trim() : null
    }
    const prov = ProvedorSchema.safeParse(cab('x-hub-provedor'))
    return criarConexoesNuvem({
      ativa: prov.success ? prov.data : null,
      claude: cab('x-hub-claude'),
      openai: cab('x-hub-openai'),
      youtube: cab('x-hub-youtube'),
    })
  }
  const emAndamento = new Map<string, Geracao>()
  /** "Cancelar" que chegou antes de o pedido dele começar a ser pago. */
  const desistidos = new Set<string>()
  /** Pelo endereço. O resumo que a IA lê é sempre o que a nossa busca trouxe, nunca um enviado pelo site. */
  const conhecidos = new Map<string, Artigo>()
  const lembrar = (artigos: Artigo[]) => {
    for (const a of artigos) {
      // Uma cópia sem resumo não apaga a que tem.
      if (!a.resumo && conhecidos.get(a.url)?.resumo) continue
      conhecidos.delete(a.url)
      conhecidos.set(a.url, a)
    }
    while (conhecidos.size > MAXIMO_DE_CONHECIDOS) conhecidos.delete(conhecidos.keys().next().value!)
  }

  function iniciar(chave: string, legenda: Legenda, chamar: Chamador, refazer: boolean): Geracao {
    const geracao: Geracao = { videoId: legenda.videoId, linhas: [], ouvintes: new Set(), esperando: [], parar: new AbortController() }
    emAndamento.set(chave, geracao)
    const emitir = (linha: LinhaDaAula) => {
      geracao.linhas.push(linha)
      geracao.ouvintes.forEach((ouvinte) => ouvinte(linha))
    }
    const terminar = (linha: LinhaDaAula) => {
      if (emAndamento.get(chave) === geracao) emAndamento.delete(chave)
      emitir(linha)
    }
    /** Soma o modelo pequeno ao da aula; sem o preço de um deles, não há custo a informar. */
    const gasto = ({ uso, curto }: Awaited<ReturnType<typeof gerarAula>>) => {
      const custo = custoEmDolares(chamar.modelo, uso)
      if (!curto) return { uso, custo }
      const doCurto = custoEmDolares(curto.modelo, curto.uso)
      return {
        uso: { entrada: uso.entrada + curto.uso.entrada, saida: uso.saida + curto.uso.saida },
        custo: custo === null || doCurto === null ? null : custo + doCurto,
      }
    }

    const reuso = { acervo, provedor: chamar.provedor, refazer, abandonada: () => !geracao.esperando.some((q) => q.naTela) }
    gerarAula(legenda, (etapa) => emitir({ etapa }), chamar, geracao.parar.signal, undefined, reuso).then(
      (r) =>
        terminar(
          r.ok
            ? { aula: r.valor, ...gasto(r), ...(r.semArtigos ? { semArtigos: true } : {}), ...(r.guardada ? { guardada: true } : {}) }
            : { erro: r.erro, ...gasto(r), ...(r.peloMenos && { peloMenos: true }) },
        ),
      (erro: unknown) => {
        registrar(erro)
        terminar({ erro: 'indisponivel' })
      },
    )
    return geracao
  }

  const app = express()
  app.disable('x-powered-by')

  app.use((req, res, next) => {
    const origem = req.headers.origin
    if (nuvem) {
      const host = req.headers.host ?? ''
      if (!host) return recusar(res, 403, 'origem-recusada')
      if (origem !== undefined) {
        try {
          if (new URL(origem).host !== host) return recusar(res, 403, 'origem-recusada')
        } catch {
          return recusar(res, 403, 'origem-recusada')
        }
      }
    } else {
      // Conferir o Host barra um site de fora que aponte o próprio nome para 127.0.0.1.
      const locais = NOMES_LOCAIS.flatMap((nome) => [`${nome}:${req.socket.localPort}`, `${nome}:${PORTA_DO_VITE}`])
      if (!locais.includes(req.headers.host ?? '') || (origem !== undefined && !locais.some((l) => origem === `http://${l}`)))
        return recusar(res, 403, 'origem-recusada')
    }
    // Exigir JSON obriga o navegador a perguntar antes (preflight), e não respondemos CORS.
    if (req.method !== 'GET' && req.method !== 'HEAD' && !/^application\/json\b/i.test(req.headers['content-type'] ?? ''))
      return recusar(res, 415, 'pedido-invalido')
    next()
  })
  app.use(express.json({ limit: '2mb' }))

  // Gastar ou mexer nas conexões exige a origem do site: o navegador sempre a envia num POST.
  // Fica na rota, para valer com qualquer grafia do caminho que o Express aceite.
  const soDoSite: RequestHandler = (req, res, next) =>
    req.headers.origin === undefined ? recusar(res, 403, 'origem-recusada') : next()

  // Um GET de outro site (uma imagem, por exemplo) não traz `Origin`: o navegador diz de onde veio aqui.
  const soDaquiNoGet: RequestHandler = (req, res, next) => (deOutroSite(req) ? recusar(res, 403, 'origem-recusada') : next())
  const deOutroSite = (req: Request) => !['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'] as string | undefined)

  const campos = (req: Request): Record<string, unknown> => (req.body ?? {}) as Record<string, unknown>

  app.post('/api/legenda', async (req, res) => {
    const { url } = campos(req)
    if (typeof url !== 'string') return recusar(res, 400, 'pedido-invalido')
    res.json(await lerLegenda(url))
  })

  /** Qual é o vídeo: para mostrar antes de a pessoa mandar preparar. Não custa nada. */
  app.post('/api/video', async (req, res) => {
    const { url } = campos(req)
    if (typeof url !== 'string') return recusar(res, 400, 'pedido-invalido')
    res.json(await conferirVideo(url))
  })

  app.post('/api/transcricao', async (req, res) => {
    const { url, texto } = campos(req)
    if (typeof url !== 'string' || typeof texto !== 'string') return recusar(res, 400, 'pedido-invalido')
    const video = await conferirVideo(url)
    if (!video.ok) return void res.json(video)
    const { temTempos, falas } = lerTranscricao(texto)
    if (falas.length === 0) return void res.json({ ok: false, erro: 'sem-legenda' })
    const legenda: Legenda = { ...video.valor, duracao: null, idioma: 'desconhecido', temTempos, falas }
    if (longa(legenda)) return recusar(res, 413, 'legenda-longa')
    res.json({ ok: true, valor: legenda })
  })

  app.post('/api/aula', soDoSite, async (req, res) => {
    const lida = LegendaSchema.safeParse(campos(req).legenda)
    if (!lida.success || lida.data.falas.length === 0) return recusar(res, 400, 'legenda-invalida')
    if (longa(lida.data)) return recusar(res, 413, 'legenda-longa')

    let desistiu = false
    let sair = () => {}
    res.on('close', () => {
      desistiu = true
      sair()
    })
    const chamar = await conexoesDaReq(req).chamarAtiva()
    if (desistiu) return

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    const enviar = (linha: LinhaDaAula) => {
      res.write(`${JSON.stringify(linha)}\n`)
      if (!('etapa' in linha)) res.end()
    }
    if (!chamar) return enviar({ erro: 'sem-conexao' })

    const refazer = campos(req).refazer === true
    const chave = createHash('sha256').update(`${chamar.modelo}\n${refazer}\n${JSON.stringify(lida.data)}`).digest('hex')
    const quem: Quem = { pedido: numeroDoPedido(req) ?? randomUUID(), naTela: true }
    if (desistidos.delete(quem.pedido)) return void res.end()
    const geracao = emAndamento.get(chave) ?? iniciar(chave, lida.data, chamar, refazer)
    geracao.esperando.push(quem)
    geracao.linhas.forEach(enviar)
    geracao.ouvintes.add(enviar)
    // Sair da tela (F5, fechar a aba) não interrompe: a aula paga termina e fica guardada.
    sair = () => {
      quem.naTela = false
      geracao.ouvintes.delete(enviar)
    }
  })

  /** Só o "Cancelar" interrompe, e só quando ninguém na tela ainda espera. */
  app.post('/api/aula/cancelar', soDoSite, (req, res) => {
    const pedido = numeroDoPedido(req)
    if (!pedido) return recusar(res, 400, 'pedido-invalido')
    res.json({ ok: true })
    for (const [chave, geracao] of emAndamento) {
      const lugar = geracao.esperando.findIndex((q) => q.pedido === pedido)
      if (lugar < 0) continue
      const [quem] = geracao.esperando.splice(lugar, 1)
      quem!.naTela = false
      // O pedido ainda na linha recebe o resto, se a geração seguir por causa de outro.
      if (geracao.esperando.some((q) => q.naTela)) return
      geracao.parar.abort()
      emAndamento.delete(chave)
      return
    }
    desistidos.add(pedido)
    while (desistidos.size > 100) desistidos.delete(desistidos.values().next().value!)
  })

  /** Antes do clique, sem gastar: esta aula já está guardada, ou sendo preparada? */
  app.post('/api/aula/guardada', soDoSite, async (req, res) => {
    const { videoId, legenda } = campos(req)
    if (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return recusar(res, 400, 'pedido-invalido')
    if ([...emAndamento.values()].some((g) => g.videoId === videoId)) return void res.json({ estado: 'andando' })
    res.json({ estado: (await jaGuardada(videoId, legenda, conexoesDaReq(req)).catch(() => false)) ? 'guardada' : 'nova' })
  })

  const jaGuardada = async (videoId: string, enviada: unknown, cx: Conexoes): Promise<boolean> => {
    const provedor: Provedor | undefined = (await cx.listar()).find((c) => c.ativa)?.provedor
    if (!provedor) return false
    const lida = LegendaSchema.safeParse(enviada)
    let legenda = lida.success && lida.data.videoId === videoId && !longa(lida.data) ? lida.data : null
    if (!legenda) {
      // Sem a legenda só dá para saber lendo, e só vale a pena quando há aula deste vídeo.
      if (!(await acervo.temAula(videoId))) return false
      const r = await lerLegenda(`https://www.youtube.com/watch?v=${videoId}`)
      legenda = r.ok ? r.valor : null
    }
    return !!legenda && (await acervo.aulaPronta(legenda, provedor)) !== null
  }

  /** Uma dúvida: o que já está guardado sai de graça; senão a IA conectada responde. */
  /**
   * O que já está sendo pago. Sair da tela não interrompe: a resposta chega e fica guardada; um
   * pedido igual espera o mesmo. Só o "Cancelar" interrompe.
   */
  /** `esperando`: os pedidos (um por clique, de qualquer aba) que ainda querem a resposta, na ordem. */
  type Pago = { parar: AbortController; fim: Promise<{ custo?: number; [campo: string]: unknown }>; esperando: Quem[] }
  const emPagamento = new Map<string, Pago>()
  const umaVez = async (chave: string, pedido: string, res: Response, fazer: (sinal: AbortSignal) => Pago['fim']) => {
    let pago = emPagamento.get(chave)
    if (!pago) {
      const parar = new AbortController()
      const novo: Pago = { parar, esperando: [], fim: undefined as never }
      novo.fim = fazer(parar.signal).finally(() => {
        if (emPagamento.get(chave) === novo) emPagamento.delete(chave)
      })
      emPagamento.set(chave, (pago = novo))
    }
    const quem: Quem = { pedido, naTela: true }
    pago.esperando.push(quem)
    res.once('close', () => {
      if (!res.writableFinished) quem.naTela = false
    })
    const r = await pago.fim
    // Quem só esperou não pagou de novo: o custo vai uma vez, para o mais antigo que está na tela.
    return pago.esperando.find((q) => q.naTela) === quem ? r : { ...r, custo: undefined }
  }
  /** Só interrompe quando ninguém na tela espera; o próximo pedido igual já começa outro. */
  const cancelar = (chave: string, pedido: string | null) => {
    const pago = emPagamento.get(chave)
    if (!pago) return
    // Sem número não há como saber de quem é: interrompe.
    if (pedido !== null) {
      const lugar = pago.esperando.findIndex((q) => q.pedido === pedido)
      if (lugar < 0) return
      pago.esperando.splice(lugar, 1)
      if (pago.esperando.some((q) => q.naTela)) return
    }
    pago.parar.abort()
    emPagamento.delete(chave)
  }
  /** O número que o navegador dá a cada clique. */
  const numeroDoPedido = (req: Request) => {
    const { pedido } = campos(req)
    return typeof pedido === 'string' && pedido && pedido.length <= 64 ? pedido : null
  }

  const lerPergunta = (req: Request) => {
    const { pergunta: bruta, contexto, deNovo } = campos(req)
    const q = typeof bruta === 'string' ? bruta.trim() : ''
    const lido = ContextoSchema.safeParse(contexto ?? null)
    if (!q || q.length > 500 || !lido.success) return null
    const chave = (denovo: boolean) => JSON.stringify(['pergunta', chaveDaPergunta(q, lido.data), denovo])
    return { q, contexto: lido.data, deNovo: deNovo === true, chave }
  }

  app.post('/api/pergunta', soDoSite, async (req, res) => {
    const pedido = lerPergunta(req)
    if (!pedido) return recusar(res, 400, 'pedido-invalido')
    const cx = conexoesDaReq(req)
    const resposta = await umaVez(pedido.chave(pedido.deNovo), numeroDoPedido(req) ?? randomUUID(), res, async (sinal) => {
      const chamar = await cx.chamarAtiva()
      const r = await responder(
        pedido.q,
        pedido.contexto,
        { acervo, perguntar: chamar?.perguntar ?? null, provedor: chamar?.provedor, buscar: buscarArtigos },
        { deNovo: pedido.deNovo, sinal },
      )
      const tokens = chamar && r.uso ? custoEmDolares(chamar.modelo, r.uso) : null
      const custo = tokens === null ? undefined : tokens + (r.buscas ?? 0) * PRECO_DA_PESQUISA
      return r.ok ? { ok: true, valor: r.valor, custo } : { ok: false, erro: r.erro, custo, peloMenos: r.peloMenos }
    })
    res.json(resposta)
  })

  app.post('/api/pergunta/cancelar', soDoSite, (req, res) => {
    const pedido = lerPergunta(req)
    if (!pedido) return recusar(res, 400, 'pedido-invalido')
    cancelar(pedido.chave(false), numeroDoPedido(req))
    cancelar(pedido.chave(true), numeroDoPedido(req))
    res.json({ ok: true })
  })

  const chaveDoArtigo = (url: string) => JSON.stringify(['artigo', url])

  /** Um artigo da pesquisa em português simples. Só com o clique: pode ser cobrado. */
  app.post('/api/artigo/entender', soDoSite, async (req, res) => {
    const { url, artigo: artigoEnviado } = campos(req)
    if (typeof url !== 'string') return recusar(res, 400, 'pedido-invalido')
    const cx = conexoesDaReq(req)
    const resposta = await umaVez(chaveDoArtigo(url), numeroDoPedido(req) ?? randomUUID(), res, async (sinal) => {
      const guardada = await acervo.explicacaoGuardada(url)
      if (guardada) return { ok: true, valor: guardada }
      const lido = nuvem && artigoEnviado ? ArtigoBodySchema.safeParse(artigoEnviado) : null
      const artigo = conhecidos.get(url) ?? (lido?.success && lido.data.url === url ? (lido.data as Artigo) : undefined)
      // O servidor reiniciou, ou o endereço não veio de uma pesquisa daqui.
      if (!artigo?.resumo) return { ok: false, erro: 'artigo-desconhecido' }
      const chamar = await cx.chamarAtiva()
      if (!chamar) return { ok: false, erro: 'sem-conexao' }
      if (sinal.aborted) return { ok: false, erro: 'indisponivel' }
      const r = await entenderArtigo(artigo, chamar.explicar, sinal)
      const custo = r.uso ? (custoEmDolares(chamar.modelo, r.uso) ?? undefined) : undefined
      if (r.uso)
        await acervo
          .registrarUso({ ...r.uso, provedor: chamar.provedor, ok: r.ok, erro: r.ok ? undefined : r.erro, temasEnviados: 0, temasUsados: 0 })
          .catch(() => {})
      // A explicação paga não se perde se a gravação falhar; só será paga de novo.
      if (r.ok) await acervo.guardarExplicacao(url, r.valor).catch(() => {})
      return r.ok ? { ok: true, valor: r.valor, custo } : { ok: false, erro: r.erro, custo }
    })
    res.json(resposta)
  })

  app.post('/api/artigo/cancelar', soDoSite, (req, res) => {
    const { url } = campos(req)
    if (typeof url !== 'string') return recusar(res, 400, 'pedido-invalido')
    cancelar(chaveDoArtigo(url), numeroDoPedido(req))
    res.json({ ok: true })
  })

  /** A pergunta de uma pesquisa, ou nulo (e o pedido já recusado). */
  const pergunta = (req: Request, res: Response): string | null => {
    if (deOutroSite(req)) {
      recusar(res, 403, 'origem-recusada')
      return null
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''
    if (!q || q.length > 300) {
      recusar(res, 400, 'pedido-invalido')
      return null
    }
    // Num pedido de ajuda não há o que sugerir, e a frase não sai daqui.
    if (avisoInteiro(q)) {
      res.json({ ok: true, valor: [] })
      return null
    }
    return q
  }

  /** A pessoa removeu o vídeo da biblioteca: os temas e a aula pronta dele saem daqui também. */
  app.delete('/api/acervo/:videoId', soDoSite, async (req, res) => {
    const videoId = String(req.params.videoId)
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return recusar(res, 400, 'pedido-invalido')
    await acervo.esquecerVideo(videoId)
    res.json({ ok: true })
  })

  app.get('/api/pesquisa/hub', async (req, res) => {
    const q = pergunta(req, res)
    if (q === null) return
    const temas = await acervo.buscar(q, 12)
    const respostas = sobre(await acervo.respostasSalvas(), q).map((r) => ({ tipo: 'resposta', ...r }))
    const assuntos = temas.map(({ id, titulo, materia, outroJeito, termos, videoId }) => ({ id, titulo, materia, texto: outroJeito, termos, videoId }))
    res.json({ ok: true, valor: [...assuntos, ...respostas] })
  })

  /** As respostas já pagas: ao lado do vídeo, as parecidas são oferecidas antes de uma nova. */
  app.get('/api/respostas', soDaquiNoGet, async (_req, res) => {
    res.json({ ok: true, valor: await acervo.respostasSalvas() })
  })

  app.get('/api/pesquisa/videos', async (req, res) => {
    const q = pergunta(req, res)
    if (q === null) return
    const chave = await conexoesDaReq(req).chaveYoutube()
    res.json(chave ? await buscarVideos(q, chave) : { ok: false, erro: 'sem-chave' })
  })

  app.get('/api/pesquisa/artigos', async (req, res) => {
    const q = pergunta(req, res)
    if (q === null) return
    // Sem IA não há tradução nem área: vai como foi escrita, às bases da pesquisa geral.
    const termo = semPergunta(q)
    const r = await buscarArtigos({ pt: termo, en: termo }, 10)
    if (!r.ok) return void res.json(r)
    lembrar(r.valor)
    const valor = r.valor.map(({ id, titulo, revista, ano, url, tipo, gratuito, resumo }) => ({
      id,
      titulo,
      revista,
      ano,
      url,
      tipo,
      gratuito,
      temResumo: !!resumo,
      ...(nuvem ? { resumo } : {}),
    }))
    res.json({ ok: true, valor, incompleto: r.incompleto })
  })

  /** Da chave só saem os 4 últimos caracteres. */
  const youtube = async (cx: Conexoes) => ({ final: (await cx.chaveYoutube())?.slice(-4) ?? null })

  app.get('/api/conexoes/aviso', async (req, res) => {
    const cx = conexoesDaReq(req)
    // Ler primeiro: é a leitura que descobre o arquivo ilegível.
    await cx.listar()
    res.json({ aviso: cx.aviso?.() ?? null })
  })

  app.get('/api/conexoes/youtube', async (req, res) => {
    res.json(await youtube(conexoesDaReq(req)))
  })
  app.put('/api/conexoes/youtube', soDoSite, async (req, res, next) => {
    const { chave } = campos(req)
    if (typeof chave !== 'string') return recusar(res, 400, 'pedido-invalido')
    const cx = conexoesDaReq(req)
    try {
      await cx.salvarChaveYoutube(chave)
      res.json({ ok: true, valor: await youtube(cx) })
    } catch (erro) {
      if (erro instanceof ChaveInvalida) return recusar(res, 400, 'chave-invalida', erro.message)
      next(erro)
    }
  })
  app.delete('/api/conexoes/youtube', soDoSite, async (req, res) => {
    const cx = conexoesDaReq(req)
    await cx.removerYoutube()
    res.json({ ok: true, valor: await youtube(cx) })
  })

  app.get('/api/conexoes/comando-do-login', soDaquiNoGet, (_req, res) => {
    res.json({ comando: comandoDoLogin(process.platform, homedir(), existsSync) })
  })

  app.get('/api/conexoes', async (req, res) => {
    res.json(await conexoesDaReq(req).listar())
  })

  const situacaoDoChatGPT = async () => {
    const c = conexoes.chatgpt!
    const conectada = await c.conectada()
    return { situacao: c.situacao(), motivo: c.motivo(), conectada, registrada: await c.registrada(), aviso: c.aviso() ?? undefined }
  }

  app.get('/api/chatgpt', soDaquiNoGet, async (_req, res) => {
    if (!conexoes.chatgpt) return recusar(res, 404, 'nao-encontrado')
    res.json(await situacaoDoChatGPT())
  })

  /** Abre o ouvinte local e devolve o endereço da entrada, que só a pessoa visita. */
  app.post('/api/chatgpt/:acao', soDoSite, async (req, res) => {
    const c = conexoes.chatgpt
    if (c && req.params.acao === 'comecar') return void res.json(await c.comecar({ outraConta: campos(req).outraConta === true }))
    if (c && req.params.acao === 'cancelar') {
      await c.cancelar()
      return void res.json(await situacaoDoChatGPT())
    }
    recusar(res, 404, 'nao-encontrado')
  })

  app.post('/api/conexoes/:acao', soDoSite, async (req, res, next) => {
    const { acao } = req.params
    const { provedor: bruto, chave } = campos(req)
    const provedor = ProvedorSchema.safeParse(bruto)
    if (!provedor.success) return recusar(res, 400, 'pedido-invalido')
    const p = provedor.data
    const cx = conexoesDaReq(req)
    try {
      if (acao === 'testar') return void res.json(await cx.testar(p))
      if (acao === 'chave' && typeof chave === 'string') {
        const saida = await cx.salvarChave(p, chave)
        if (saida) return void res.json({ ok: true, valor: await cx.listar(), aviso: saida.aviso })
      }
      else if (acao === 'login' && p === 'claude') await cx.usarLogin(p)
      else if (acao === 'ativar') await cx.ativar(p)
      else if (acao === 'remover') {
        const saida = await cx.remover(p)
        if (saida) return void res.json({ ok: true, valor: await cx.listar(), aviso: saida.aviso })
      } else return recusar(res, 400, 'pedido-invalido')
      res.json({ ok: true, valor: await cx.listar() })
    } catch (erro) {
      if (erro instanceof ChaveInvalida) return recusar(res, 400, 'chave-invalida', erro.message)
      if (erro instanceof SemConexao) return recusar(res, 400, 'sem-conexao', erro.message)
      next(erro)
    }
  })

  app.use('/api', (_req, res) => recusar(res, 404, 'nao-encontrado'))

  if (site) {
    app.use(express.static(site))
    // As páginas do site (como /assistir/...) são todas o mesmo index.html.
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile('index.html', { root: site }) : next()))
  }

  const aoFalhar: ErrorRequestHandler = (erro: { status?: number }, _req, res, _next) => {
    if (erro.status === 413) return recusar(res, 413, 'pedido-grande')
    if (erro.status === 400) return recusar(res, 400, 'pedido-invalido')
    registrar(erro)
    if (res.headersSent) return void res.end()
    recusar(res, 500, 'falha')
  }
  app.use(aoFalhar)

  return app
}

/** Só o tipo: a mensagem pode levar a legenda, o corpo do pedido ou a chave. */
function registrar(erro: unknown): void {
  console.warn(`Falha no servidor: ${erro instanceof Error ? erro.constructor.name : typeof erro}`)
}
