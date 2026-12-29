// "Entrar com ChatGPT": o uso vai para o plano da pessoa. Vale para aplicativos locais de código
// aberto (developers.openai.com/siwc/token-sharing-open-source).
// Os tokens ficam só aqui, num arquivo do perfil: nunca em resposta, log ou mensagem de erro.
import { createHash, createPublicKey, randomBytes, randomUUID, verify } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { z } from 'zod'

const EMISSOR = 'https://auth.openai.com'
const AUTORIZAR = `${EMISSOR}/api/accounts/authorize`
const TOKEN = `${EMISSOR}/api/accounts/oauth/token`
const DESCOBERTA = `${EMISSOR}/.well-known/openid-configuration`
const RECURSO = 'https://api.openai.com/v1'
const DO_PLANO = 'chatgpt.tokens.use.direct'
const ESCOPOS = `openid profile email offline_access resource.invoke ${DO_PLANO}`
const NOME = 'Hub de ensino'
const PRAZO_MS = 5 * 60_000
const FOLGA_S = 5
/** Renova com esta antecedência. */
const ANTECEDENCIA_MS = 60_000
const PEDIDO_MS = 20_000
/** O token de renovação não serve mais: só uma entrada nova resolve. */
const FIM_DO_LOGIN = new Set([
  'invalid_grant', 'invalid_refresh_token', 'token_expired', 'refresh_token_expired',
  'refresh_token_invalidated', 'refresh_token_reused',
])

export type Situacao = 'parado' | 'esperando' | 'conectado' | 'recusado' | 'erro'
export type Motivo = 'sem-plano' | 'prazo' | 'incompleto' | 'negado' | 'outra-conta' | 'falha'

export type EntradaChatGPT = {
  /** `outraConta`: registra mais uma, sem mexer na atual até a entrada dar certo. */
  comecar(o?: { outraConta?: boolean }): Promise<{ url: string }>
  situacao(): Situacao
  motivo(): Motivo | null
  cancelar(): Promise<void>
  /** `renovar`: a API recusou o token; troca mesmo sem estar vencendo. */
  tokenValido(renovar?: boolean): Promise<string | null>
  /** A API recusou também o token novo: só outra entrada resolve. Os tokens ficam no arquivo. */
  recusar(): void
  /** Algo sobre o arquivo ou a revogação que a pessoa precisa saber. */
  aviso(): string | null
  /** Há um registro deste aplicativo, com ou sem tokens. */
  registrada(): Promise<boolean>
  /** Há tokens guardados (podem estar vencidos e ainda renovar). */
  conectada(): Promise<boolean>
  /** Os modelos da conta que são para mostrar, na ordem do servidor. */
  modelos(): Promise<string[]>
  sair(): Promise<{ confirmada: boolean }>
}

const Guardado = z.object({
  hostId: z.string(),
  clientId: z.string().optional(),
  sub: z.string().optional(),
  tokens: z.object({ acesso: z.string(), renovacao: z.string(), venceEm: z.number() }).optional(),
  /** Registros de outras contas usadas aqui: nunca são sobrescritos. */
  anteriores: z.array(z.object({ clientId: z.string(), sub: z.string() })).optional(),
})
type Guardado = z.infer<typeof Guardado>

const Tokens = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().positive(),
  scope: z.string().optional(),
  id_token: z.string().optional(),
})

class Falha extends Error {
  constructor(readonly motivo: Motivo) {
    super(motivo)
  }
}

const aleatorio = () => randomBytes(32).toString('base64url')
const lerParte = (parte: string): Record<string, unknown> => JSON.parse(Buffer.from(parte, 'base64url').toString('utf8'))

const pagina = (texto: string) =>
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${NOME}</title><p>${texto}</p></html>`

export function criarEntradaChatGPT(o: {
  pasta: string
  buscar?: typeof fetch
  agora?: () => number
  /** Chamado depois de os tokens estarem guardados. */
  aoConectar?: () => Promise<void>
  esperar?: (ms: number) => Promise<unknown>
  escrever?: typeof writeFile
}): EntradaChatGPT {
  const { pasta, buscar = fetch, agora = Date.now, aoConectar, escrever = writeFile } = o
  const esperar = o.esperar ?? ((ms: number) => new Promise((pronto) => setTimeout(pronto, ms)))
  const caminho = join(pasta, 'chatgpt.json')
  let situacao: Situacao = 'parado'
  let motivo: Motivo | null = null
  let tentativa: { ouvinte: Server; prazo: NodeJS.Timeout } | null = null
  let renovando: Promise<string | null> | null = null
  /** Cada entrada tem um número; começar outra, cancelar ou sair deixa as anteriores sem valor. */
  let numero = 0
  let emVoo: Promise<void> = Promise.resolve()
  let recusada = false
  let separado: string | null = null
  let semRevogacao = false
  /** Tokens renovados que o disco recusou: valem no lugar dos do arquivo (`antiga`) até gravar. */
  let naMemoria: { antiga: string; tokens: NonNullable<Guardado['tokens']> } | null = null

  async function ler(): Promise<Guardado | null> {
    let texto: string
    try {
      texto = await readFile(caminho, 'utf8')
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw erro
    }
    try {
      const dados = Guardado.parse(JSON.parse(texto))
      return naMemoria && dados.tokens?.renovacao === naMemoria.antiga ? { ...dados, tokens: naMemoria.tokens } : dados
    } catch {
      // Ilegível: vai para um nome à parte, para nada ser gravado por cima.
      const outro = `chatgpt-ilegivel-${new Date(agora()).toISOString().replace(/[:.]/g, '-')}.json`
      try {
        await rename(caminho, join(pasta, outro))
        separado = outro
        console.warn(`chatgpt.json ilegível; guardado como ${outro}`)
      } catch (erro) {
        // Outra leitura já o separou.
        if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') throw erro
      }
      return null
    }
  }

  /** Arquivo à parte e troca de uma vez: os dois tokens mudam juntos. */
  async function gravar(dados: Guardado): Promise<void> {
    await mkdir(pasta, { recursive: true, mode: 0o700 })
    for (const nome of await readdir(pasta))
      if (nome.startsWith('chatgpt.json.') && nome.endsWith('.tmp')) await rm(join(pasta, nome), { force: true })
    const provisorio = `${caminho}.${randomUUID()}.tmp`
    try {
      await escrever(provisorio, JSON.stringify(dados), { mode: 0o600, flag: 'wx' })
      await rename(provisorio, caminho)
    } finally {
      await rm(provisorio, { force: true })
    }
  }

  const pedir = (url: string, corpo?: Record<string, string>) =>
    buscar(url, {
      signal: AbortSignal.timeout(PEDIDO_MS),
      redirect: 'error',
      ...(corpo && { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: String(new URLSearchParams(corpo)) }),
    })

  async function descobrir() {
    const r = await pedir(DESCOBERTA)
    // Só endereços do próprio emissor.
    const doEmissor = z.string().refine((u) => u.startsWith(`${EMISSOR}/`))
    return z.object({ jwks_uri: doEmissor, revocation_endpoint: doEmissor }).parse(await r.json())
  }

  /** Devolve o `sub` se o ID token for do emissor, para este aplicativo e para este pedido. */
  async function conferirId(idToken: string, clientId: string, nonce: string): Promise<string> {
    const partes = idToken.split('.')
    if (partes.length !== 3) throw new Falha('falha')
    const [cabecalho, corpo, assinatura] = partes as [string, string, string]
    const { alg, kid } = lerParte(cabecalho)
    if (alg !== 'RS256') throw new Falha('falha')
    const { jwks_uri } = await descobrir()
    const { keys } = (await (await pedir(jwks_uri)).json()) as { keys: { kid?: string; kty: string }[] }
    const jwk = keys.find((k) => k.kid === kid)
    if (!jwk || !verify('RSA-SHA256', Buffer.from(`${cabecalho}.${corpo}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(assinatura, 'base64url')))
      throw new Falha('falha')
    const d = lerParte(corpo)
    const segundos = agora() / 1000
    const publico = Array.isArray(d.aud) ? d.aud : [d.aud]
    if (
      d.iss !== EMISSOR ||
      !publico.includes(clientId) ||
      typeof d.exp !== 'number' || d.exp + FOLGA_S < segundos ||
      typeof d.iat !== 'number' || d.iat - FOLGA_S > segundos ||
      d.nonce !== nonce ||
      typeof d.sub !== 'string' || !d.sub
    )
      throw new Falha('falha')
    return d.sub
  }

  function fechar() {
    if (!tentativa) return
    clearTimeout(tentativa.prazo)
    tentativa.ouvinte.close()
    tentativa.ouvinte.closeAllConnections()
    tentativa = null
  }

  type Pedido = { numero: number; outraConta: boolean; verificador: string; nonce: string; redirect: string }

  async function concluir(volta: URLSearchParams, pedido: Pedido) {
    const valendo = () => {
      if (pedido.numero !== numero) throw new Falha('falha')
    }
    valendo()
    if (volta.has('error')) throw new Falha(volta.get('error') === 'access_denied' ? 'negado' : 'falha')
    const salvo = (await ler())!
    // Para outra conta, o registro atual não entra no pedido.
    const dados: Guardado = pedido.outraConta ? { hostId: salvo.hostId } : salvo
    const devolvido = volta.get('client_id')
    if (dados.clientId && devolvido && devolvido !== dados.clientId) throw new Falha('falha')
    const clientId = dados.clientId ?? devolvido
    const code = volta.get('code')
    if (!clientId || !code) throw new Falha('incompleto')
    // O registro vale mesmo que a troca falhe: a próxima tentativa o reaproveita.
    valendo()
    if (!pedido.outraConta) await gravar({ ...dados, clientId })
    const r = await pedir(TOKEN, {
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      code_verifier: pedido.verificador,
      redirect_uri: pedido.redirect,
      resource: RECURSO,
    })
    if (!r.ok) throw new Falha('falha')
    const t = Tokens.parse(await r.json())
    if (!t.id_token) throw new Falha('falha')
    const sub = await conferirId(t.id_token, clientId, pedido.nonce)
    if (dados.sub && dados.sub !== sub) throw new Falha('outra-conta')
    const atual = pedido.outraConta && salvo.clientId && salvo.sub ? [{ clientId: salvo.clientId, sub: salvo.sub }] : []
    const anteriores = [...(salvo.anteriores ?? []), ...atual].filter((c) => c.clientId !== clientId)
    const semTokens: Guardado = { hostId: dados.hostId, clientId, sub, ...(anteriores.length && { anteriores }) }
    valendo()
    if (!t.scope?.split(' ').includes(DO_PLANO)) {
      // Outra conta sem o plano: a atual continua como estava.
      if (!pedido.outraConta) await gravar(semTokens)
      throw new Falha('sem-plano')
    }
    await gravar({ ...semTokens, tokens: { acesso: t.access_token, renovacao: t.refresh_token, venceEm: agora() + t.expires_in * 1000 } })
    recusada = false
    separado = null
    naMemoria = null
    semRevogacao = false
    valendo()
    await aoConectar?.()
    // A conta que saiu de uso tem o acesso encerrado; o registro dela fica.
    if (atual.length && salvo.tokens) semRevogacao = !(await revogar(salvo.tokens.renovacao, salvo.clientId!))
  }

  async function cancelar() {
    numero += 1
    fechar()
    if (situacao === 'esperando') situacao = 'parado'
  }

  async function renovar(dados: Guardado): Promise<string | null> {
    const { tokens, clientId } = dados
    const r = await pedir(TOKEN, { grant_type: 'refresh_token', client_id: clientId!, refresh_token: tokens!.renovacao, resource: RECURSO }).catch(() => null)
    const corpo: unknown = await r?.json().catch(() => null)
    const t = r?.ok ? Tokens.safeParse(corpo) : null
    const atual = await ler()
    // Saiu, ou outra entrada trocou os tokens enquanto isso: não mexe.
    if (atual?.tokens?.renovacao !== tokens!.renovacao) return atual?.tokens?.acesso ?? null
    if (t?.success) {
      const novos = { acesso: t.data.access_token, renovacao: t.data.refresh_token, venceEm: agora() + t.data.expires_in * 1000 }
      try {
        await gravar({ ...atual, tokens: novos })
        naMemoria = null
      } catch {
        // O token antigo já não vale: perder o novo obrigaria a entrar de novo agora.
        naMemoria = { antiga: naMemoria?.antiga ?? tokens!.renovacao, tokens: novos }
        console.warn('chatgpt.json: não foi possível gravar os tokens renovados')
      }
      return novos.acesso
    }
    const erro = (corpo as { error?: unknown } | null)?.error
    const codigo = typeof erro === 'string' ? erro : (erro as { code?: string } | undefined)?.code
    if (r && codigo && FIM_DO_LOGIN.has(codigo)) {
      await gravar({ ...atual, tokens: undefined })
      return null
    }
    // Falha passageira: segue com o que há; se já venceu, o pedido à IA é recusado.
    return tokens!.acesso
  }

  async function tokenValido(forcar = false): Promise<string | null> {
    const dados = await ler()
    if (recusada || !dados?.tokens || !dados.clientId) return null
    if (!forcar && agora() < dados.tokens.venceEm - ANTECEDENCIA_MS) return dados.tokens.acesso
    renovando ??= renovar(dados).finally(() => (renovando = null))
    return renovando
  }

  async function revogar(renovacao: string, clientId: string): Promise<boolean> {
    for (let vez = 0; vez < 3; vez += 1) {
      if (vez) await esperar(500 * 4 ** (vez - 1))
      try {
        const { revocation_endpoint } = await descobrir()
        const r = await pedir(revocation_endpoint, { token: renovacao, token_type_hint: 'refresh_token', client_id: clientId })
        if (r.ok) return true
        if (r.status < 500) return false
      } catch {
        // Rede: tenta de novo.
      }
    }
    return false
  }

  return {
    async comecar({ outraConta = false } = {}) {
      await cancelar()
      const minha = numero
      // Uma antiga ainda em andamento termina antes: ela não grava mais nada.
      await emVoo
      const semPlano = !outraConta && motivo === 'sem-plano'
      const dados = (await ler()) ?? { hostId: `urn:uuid:${randomUUID()}` }
      await gravar(dados)
      const state = aleatorio()
      const nonce = aleatorio()
      const verificador = aleatorio()
      let usado = false
      let redirect = ''
      const ouvinte = createServer((req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1')
        const responder = (status: number, texto: string) =>
          res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', connection: 'close' }).end(pagina(texto))
        if (req.method !== 'GET' || url.pathname !== '/auth/callback' || usado || url.searchParams.get('state') !== state)
          return void responder(400, 'Este endereço não vale.')
        // Uma vez só: para de aceitar outras voltas.
        usado = true
        clearTimeout(prazo)
        ouvinte.close()
        emVoo = concluir(url.searchParams, { numero: minha, outraConta, verificador, nonce, redirect }).then(
          () => {
            if (minha !== numero) return void responder(200, 'Esta entrada foi abandonada. Volte ao hub.')
            situacao = 'conectado'
            responder(200, 'Conectado. Pode fechar esta aba e voltar ao hub.')
          },
          (erro: unknown) => {
            if (minha !== numero) return void responder(200, 'Esta entrada foi abandonada. Volte ao hub.')
            motivo = erro instanceof Falha ? erro.motivo : 'falha'
            situacao = motivo === 'negado' || motivo === 'sem-plano' ? 'recusado' : 'erro'
            responder(200, 'A entrada não foi concluída. Volte ao hub para ver o motivo.')
          },
        )
      })
      await new Promise<void>((pronto, falhou) => ouvinte.once('error', falhou).listen(0, '127.0.0.1', pronto))
      const prazo = setTimeout(() => {
        fechar()
        situacao = 'erro'
        motivo = 'prazo'
      }, PRAZO_MS)
      tentativa = { ouvinte, prazo }
      redirect = `http://127.0.0.1:${(ouvinte.address() as AddressInfo).port}/auth/callback`
      situacao = 'esperando'
      motivo = null
      const url = new URL(AUTORIZAR)
      url.search = String(
        new URLSearchParams({
          response_type: 'code',
          client_id: (!outraConta && dados.clientId) || 'dynamic_agent_client',
          ...((outraConta || !dados.clientId) && { agent_name_hint: NOME }),
          ext_agent_host_id: dados.hostId,
          redirect_uri: redirect,
          scope: ESCOPOS,
          resource: RECURSO,
          state,
          nonce,
          code_challenge: createHash('sha256').update(verificador).digest('base64url'),
          code_challenge_method: 'S256',
          ...(semPlano && { prompt: 'consent' }),
        }),
      )
      return { url: url.href }
    },

    situacao: () => situacao,
    motivo: () => motivo,
    cancelar,
    tokenValido,
    conectada: async () => !recusada && !!(await ler())?.tokens,
    recusar: () => void (recusada = true),
    aviso: () =>
      [
        separado && `O arquivo da entrada com o ChatGPT estava ilegível e foi guardado como ${separado}. Entre de novo.`,
        naMemoria && 'Não consegui gravar a entrada com o ChatGPT neste computador. Ela vale até o hub ser fechado; confira o espaço e as permissões do disco.',
        semRevogacao && 'O ChatGPT não confirmou o encerramento do acesso da conta anterior. Confira em chatgpt.com, nas configurações de uso.',
      ]
        .filter(Boolean)
        .join(' ') || null,
    registrada: async () => !!(await ler())?.clientId,

    async modelos() {
      let token = await tokenValido()
      if (!token) return []
      const listar = () => buscar(`${RECURSO}/models`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(PEDIDO_MS) })
      let r = await listar()
      if (r.status === 401 && (token = await tokenValido(true))) r = await listar()
      if (!r.ok) throw Object.assign(new Error('modelos'), { status: r.status })
      const lista = z.object({ models: z.array(z.object({ slug: z.string(), visibility: z.string().optional() })) }).parse(await r.json())
      return lista.models.filter((m) => m.visibility === 'list').map((m) => m.slug)
    },

    async sair() {
      await cancelar()
      await emVoo
      await renovando?.catch(() => {})
      const dados = await ler()
      situacao = 'parado'
      motivo = null
      recusada = false
      semRevogacao = false
      naMemoria = null
      if (!dados?.tokens) return { confirmada: true }
      const confirmada = await revogar(dados.tokens.renovacao, dados.clientId!)
      // Confirmada ou não, os tokens saem deste computador. O registro do aplicativo fica.
      await gravar({ ...dados, tokens: undefined })
      return { confirmada }
    },
  }
}
