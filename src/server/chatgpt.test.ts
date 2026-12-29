// Sem rede: o `fetch` é falso e o emissor assina com um par de chaves daqui. O ouvinte é de verdade, em 127.0.0.1.
import { generateKeyPairSync, createSign } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { criarEntradaChatGPT, type EntradaChatGPT } from './chatgpt'

const PLANO = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct'
const par = generateKeyPairSync('rsa', { modulusLength: 2048 })
const outro = generateKeyPairSync('rsa', { modulusLength: 2048 })
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
function idToken(dados: object, chave = par.privateKey, alg = 'RS256') {
  const corpo = `${b64({ alg, kid: 'k1' })}.${b64(dados)}`
  return `${corpo}.${createSign('RSA-SHA256').update(corpo).sign(chave).toString('base64url')}`
}

let pasta: string
let agora: number
let entrada: EntradaChatGPT
let pedidos: { url: string; corpo: URLSearchParams; cabecalhos: Record<string, string> }[]
let declaracoes: Record<string, unknown>
let resposta: Record<string, unknown>
let chave = par.privateKey
let alg = 'RS256'
let renovacoes: () => Response
let revogacao: () => Response
let conectou: number
let esperas: number[]
let discoCheio: boolean
/** Enquanto houver, a troca do código espera por isto. */
let segurar: Promise<void> | null
let nonce = ''

const json = (dados: unknown, status = 200) => new Response(JSON.stringify(dados), { status, headers: { 'content-type': 'application/json' } })

const buscar = vi.fn(async (entrada: string | URL | Request, opcoes: RequestInit = {}) => {
  const url = String(entrada)
  const corpo = new URLSearchParams(String(opcoes.body ?? ''))
  pedidos.push({ url, corpo, cabecalhos: (opcoes.headers ?? {}) as Record<string, string> })
  if (url.endsWith('/.well-known/openid-configuration'))
    return json({ issuer: 'https://auth.openai.com', jwks_uri: 'https://auth.openai.com/jwks', revocation_endpoint: 'https://auth.openai.com/revoke' })
  if (url === 'https://auth.openai.com/jwks') return json({ keys: [{ ...par.publicKey.export({ format: 'jwk' }), kid: 'k1' }] })
  if (url === 'https://auth.openai.com/revoke') return revogacao()
  if (url === 'https://api.openai.com/v1/models')
    return json({ models: [{ slug: 'oculto', visibility: 'hide' }, { slug: 'gpt-da-conta', display_name: 'GPT', visibility: 'list' }] })
  if (corpo.get('grant_type') === 'refresh_token') return renovacoes()
  await segurar
  const segundos = Math.floor(agora / 1000)
  return json({
    access_token: 'ACESSO-1', refresh_token: 'RENOVA-1', expires_in: 3600, scope: PLANO,
    id_token: idToken({ iss: 'https://auth.openai.com', aud: 'oaiapp_1', exp: segundos + 3600, iat: segundos, nonce, sub: 'pessoa', ...declaracoes }, chave, alg),
    ...resposta,
  })
}) as unknown as typeof fetch

beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'hub-chatgpt-'))
  agora = Date.parse('2026-12-28T12:00:00Z')
  pedidos = []
  declaracoes = {}
  resposta = {}
  chave = par.privateKey
  alg = 'RS256'
  conectou = 0
  esperas = []
  discoCheio = false
  segurar = null
  renovacoes = () => json({ access_token: 'ACESSO-2', refresh_token: 'RENOVA-2', expires_in: 3600, scope: PLANO })
  revogacao = () => json({})
  entrada = criarEntradaChatGPT({
    pasta, buscar, agora: () => agora, aoConectar: async () => void (conectou += 1),
    esperar: async (ms) => void esperas.push(ms),
    escrever: async (...a) => {
      if (discoCheio) throw new Error('ENOSPC')
      await writeFile(...a)
    },
  })
})
afterEach(async () => {
  await entrada.cancelar()
  await rm(pasta, { recursive: true, force: true })
})

/** A volta do navegador ao ouvinte local. */
const visitar = (url: string) =>
  new Promise<{ status: number; texto: string }>((pronto, falhou) =>
    get(url, { agent: false }, (r) => {
      let texto = ''
      r.on('data', (p) => (texto += p))
      r.on('end', () => pronto({ status: r.statusCode!, texto }))
    }).on('error', falhou),
  )

async function comecar() {
  const url = new URL((await entrada.comecar()).url)
  nonce = url.searchParams.get('nonce')!
  return url
}
const voltar = (pedido: URL, params: Record<string, string> = {}) => {
  const volta = new URL(pedido.searchParams.get('redirect_uri')!)
  volta.search = String(new URLSearchParams({ state: pedido.searchParams.get('state')!, code: 'CODIGO', client_id: 'oaiapp_1', ...params }))
  return visitar(volta.href)
}
const entrar = async () => voltar(await comecar())
const trocas = () => pedidos.filter((p) => p.url === 'https://auth.openai.com/api/accounts/oauth/token')
const guardado = async () => JSON.parse(await readFile(join(pasta, 'chatgpt.json'), 'utf8'))

describe('o pedido de entrada', () => {
  it('segue o protocolo: PKCE S256, volta em 127.0.0.1 e o registro só na primeira vez', async () => {
    const url = await comecar()
    expect(url.origin + url.pathname).toBe('https://auth.openai.com/api/accounts/authorize')
    const p = Object.fromEntries(url.searchParams)
    expect(p).toMatchObject({ response_type: 'code', client_id: 'dynamic_agent_client', scope: PLANO, resource: 'https://api.openai.com/v1', code_challenge_method: 'S256' })
    expect(p.redirect_uri).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/)
    expect(p.ext_agent_host_id).toMatch(/^urn:uuid:[0-9a-f-]{36}$/)
    expect(p.agent_name_hint).toBeTruthy()
    expect(entrada.situacao()).toBe('esperando')
    await voltar(url)
    const outra = await comecar()
    expect(outra.searchParams.get('client_id')).toBe('oaiapp_1')
    expect(outra.searchParams.has('agent_name_hint')).toBe(false)
    expect(outra.searchParams.get('ext_agent_host_id')).toBe(p.ext_agent_host_id)
    expect(outra.searchParams.get('state')).not.toBe(p.state)
  })

  it('troca o código sem segredo e conecta', async () => {
    const volta = await entrar()
    expect(volta.status).toBe(200)
    expect(entrada.situacao()).toBe('conectado')
    expect(conectou).toBe(1)
    const c = Object.fromEntries(trocas()[0]!.corpo)
    expect(c).toMatchObject({ grant_type: 'authorization_code', client_id: 'oaiapp_1', code: 'CODIGO', resource: 'https://api.openai.com/v1' })
    expect(c.code_verifier).toHaveLength(43)
    expect(c.client_secret).toBeUndefined()
    expect(await entrada.tokenValido()).toBe('ACESSO-1')
    expect(await entrada.modelos()).toEqual(['gpt-da-conta'])
    expect(volta.texto).not.toMatch(/ACESSO|RENOVA|CODIGO/)
  })
})

describe('o que é recusado', () => {
  it('state errado: nada é trocado, e a tentativa continua valendo', async () => {
    const url = await comecar()
    expect((await voltar(url, { state: 'outro' })).status).toBe(400)
    expect(trocas()).toHaveLength(0)
    expect(entrada.situacao()).toBe('esperando')
    await voltar(url)
    expect(entrada.situacao()).toBe('conectado')
  })

  it('access_denied vira "recusado" sem trocar o código', async () => {
    await voltar(await comecar(), { error: 'access_denied' })
    expect(entrada.situacao()).toBe('recusado')
    expect(trocas()).toHaveLength(0)
  })

  it('a volta vale uma vez só', async () => {
    const url = await comecar()
    await voltar(url)
    await expect(voltar(url)).rejects.toThrow()
    expect(trocas()).toHaveLength(1)
  })

  it('sem client_id na volta, o registro fica incompleto', async () => {
    const url = await comecar()
    const volta = new URL(url.searchParams.get('redirect_uri')!)
    volta.search = String(new URLSearchParams({ state: url.searchParams.get('state')!, code: 'CODIGO' }))
    await visitar(volta.href)
    expect(entrada.situacao()).toBe('erro')
    expect(trocas()).toHaveLength(0)
  })

  it.each([
    ['assinatura de outra chave', () => (chave = outro.privateKey)],
    ['outro algoritmo', () => (alg = 'none')],
    ['outro emissor', () => (declaracoes = { iss: 'https://exemplo.dev' })],
    ['outro público', () => (declaracoes = { aud: 'oaiapp_2' })],
    ['vencido', () => (declaracoes = { exp: agora / 1000 - 60 })],
    ['emitido no futuro', () => (declaracoes = { iat: agora / 1000 + 60 })],
    ['outro nonce', () => (declaracoes = { nonce: 'x' })],
    ['sem sub', () => (declaracoes = { sub: '' })],
  ])('ID token com %s não conecta', async (_nome, estragar) => {
    estragar()
    await entrar()
    expect(entrada.situacao()).toBe('erro')
    expect(await entrada.tokenValido()).toBeNull()
    expect(conectou).toBe(0)
  })

  it('sem o direito de usar o plano, não conecta; a nova tentativa pede o consentimento', async () => {
    resposta = { scope: 'openid profile email' }
    await entrar()
    expect(entrada.situacao()).toBe('recusado')
    expect(entrada.motivo()).toBe('sem-plano')
    expect(await entrada.tokenValido()).toBeNull()
    expect((await comecar()).searchParams.get('prompt')).toBe('consent')
  })

  it('o código vencido é descartado e o client id fica', async () => {
    const url = await comecar()
    vi.mocked(buscar).mockImplementationOnce(async () => json({ error: 'invalid_grant' }, 400))
    await voltar(url)
    expect(entrada.situacao()).toBe('erro')
    expect((await comecar()).searchParams.get('client_id')).toBe('oaiapp_1')
  })

  it('passados 5 minutos, o ouvinte fecha', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const url = await comecar()
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    vi.useRealTimers()
    expect(entrada.situacao()).toBe('erro')
    expect(entrada.motivo()).toBe('prazo')
    await expect(voltar(url)).rejects.toThrow()
  })

  it('cancelar fecha o ouvinte', async () => {
    const url = await comecar()
    await entrada.cancelar()
    expect(entrada.situacao()).toBe('parado')
    await expect(voltar(url)).rejects.toThrow()
  })
})

describe('os tokens', () => {
  it('perto de vencer, renova os dois juntos; duas renovações viram uma', async () => {
    await entrar()
    agora += 3590_000
    expect(await Promise.all([entrada.tokenValido(), entrada.tokenValido()])).toEqual(['ACESSO-2', 'ACESSO-2'])
    const r = trocas().filter((p) => p.corpo.get('grant_type') === 'refresh_token')
    expect(r).toHaveLength(1)
    expect(Object.fromEntries(r[0]!.corpo)).toEqual({ grant_type: 'refresh_token', client_id: 'oaiapp_1', refresh_token: 'RENOVA-1', resource: 'https://api.openai.com/v1' })
    expect((await guardado()).tokens).toMatchObject({ acesso: 'ACESSO-2', renovacao: 'RENOVA-2' })
  })

  it('renovação recusada apaga os tokens e pede nova entrada', async () => {
    await entrar()
    renovacoes = () => json({ error: 'refresh_token_reused' }, 400)
    agora += 3590_000
    expect(await entrada.tokenValido()).toBeNull()
    expect((await guardado()).tokens).toBeUndefined()
    expect((await guardado()).clientId).toBe('oaiapp_1')
  })

  it('falha passageira não apaga nada', async () => {
    await entrar()
    renovacoes = () => json({}, 503)
    agora += 3590_000
    expect(await entrada.tokenValido()).toBe('ACESSO-1')
    expect((await guardado()).tokens.renovacao).toBe('RENOVA-1')
  })

  it('sair revoga e apaga; sem confirmação, apaga aqui e avisa', async () => {
    await entrar()
    expect(await entrada.sair()).toEqual({ confirmada: true })
    expect(Object.fromEntries(pedidos.at(-1)!.corpo)).toEqual({ token: 'RENOVA-1', token_type_hint: 'refresh_token', client_id: 'oaiapp_1' })
    expect((await guardado()).tokens).toBeUndefined()
    await entrar()
    revogacao = () => json({}, 500)
    expect(await entrada.sair()).toEqual({ confirmada: false })
    expect(await entrada.tokenValido()).toBeNull()
  })

  it('nenhum token aparece na situação, no motivo ou no log', async () => {
    const logs = [vi.spyOn(console, 'log'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')]
    await entrar()
    renovacoes = () => json({ error: 'invalid_grant', detalhe: 'RENOVA-1' }, 400)
    agora += 3590_000
    await entrada.tokenValido()
    expect(JSON.stringify([entrada.situacao(), entrada.motivo(), ...logs.flatMap((l) => l.mock.calls)])).not.toMatch(/ACESSO|RENOVA/)
    logs.forEach((l) => l.mockRestore())
  })
})

/** Uma entrada que fica presa na troca do código até `soltar`. */
async function presa() {
  let soltar!: () => void
  segurar = new Promise<void>((r) => (soltar = r))
  const url = await comecar()
  const volta = voltar(url).catch(() => null)
  await vi.waitFor(() => expect(trocas()).toHaveLength(1))
  return { soltar: () => (segurar = null, soltar()), volta }
}

describe('uma tentativa de cada vez', () => {
  it('cancelada no meio da troca, não grava nem conecta', async () => {
    const { soltar, volta } = await presa()
    await entrada.cancelar()
    soltar()
    await volta
    expect((await guardado()).tokens).toBeUndefined()
    expect(conectou).toBe(0)
    expect(entrada.situacao()).toBe('parado')
    expect(entrada.motivo()).toBeNull()
  })

  it('"sair" espera a que está em andamento, e nada fica depois', async () => {
    const { soltar, volta } = await presa()
    let saiu = false
    const saida = entrada.sair().then(() => (saiu = true))
    await new Promise((r) => setTimeout(r, 30))
    expect(saiu).toBe(false)
    soltar()
    await Promise.all([volta, saida])
    expect((await guardado()).tokens).toBeUndefined()
    expect(conectou).toBe(0)
  })

  it('a antiga não mexe na situação da nova', async () => {
    const { soltar, volta } = await presa()
    const nova = comecar()
    soltar()
    await Promise.all([volta, nova])
    expect(entrada.situacao()).toBe('esperando')
    expect((await guardado()).tokens).toBeUndefined()
    expect(conectou).toBe(0)
  })
})

describe('recusa de verdade e arquivo estragado', () => {
  it('a renovação forçada troca o token mesmo sem estar vencendo', async () => {
    await entrar()
    expect(await entrada.tokenValido(true)).toBe('ACESSO-2')
  })

  it('recusado com o token novo: deixa de estar conectado até outra entrada', async () => {
    await entrar()
    entrada.recusar()
    expect(await entrada.conectada()).toBe(false)
    expect(await entrada.tokenValido()).toBeNull()
    expect((await guardado()).tokens).toBeTruthy()
    await entrar()
    expect(await entrada.conectada()).toBe(true)
  })

  it('arquivo ilegível é posto de lado, avisado e nunca apagado', async () => {
    await writeFile(join(pasta, 'chatgpt.json'), '{estragado')
    expect(await entrada.conectada()).toBe(false)
    const [outro] = (await readdir(pasta)).filter((n) => n.startsWith('chatgpt-ilegivel-'))
    expect(await readFile(join(pasta, outro!), 'utf8')).toBe('{estragado')
    expect(entrada.aviso()).toContain(outro)
    await entrar()
    expect(await readFile(join(pasta, outro!), 'utf8')).toBe('{estragado')
  })
})

describe('usar outra conta', () => {
  it('registra outra sem mexer na atual até a entrada dar certo, e guarda o registro antigo', async () => {
    await entrar()
    const url = new URL((await entrada.comecar({ outraConta: true })).url)
    nonce = url.searchParams.get('nonce')!
    expect(url.searchParams.get('client_id')).toBe('dynamic_agent_client')
    expect((await guardado()).clientId).toBe('oaiapp_1')
    expect((await guardado()).tokens.acesso).toBe('ACESSO-1')
    declaracoes = { aud: 'oaiapp_2', sub: 'outra-pessoa' }
    await voltar(url, { client_id: 'oaiapp_2' })
    expect(entrada.situacao()).toBe('conectado')
    expect(await guardado()).toMatchObject({ clientId: 'oaiapp_2', sub: 'outra-pessoa', anteriores: [{ clientId: 'oaiapp_1', sub: 'pessoa' }] })
  })

  it('cancelada, a conta atual continua como estava', async () => {
    await entrar()
    await entrada.comecar({ outraConta: true })
    await entrada.cancelar()
    expect((await guardado()).clientId).toBe('oaiapp_1')
    expect(await entrada.tokenValido()).toBe('ACESSO-1')
  })
})

const outraContaEntra = async () => {
  const url = new URL((await entrada.comecar({ outraConta: true })).url)
  nonce = url.searchParams.get('nonce')!
  declaracoes = { aud: 'oaiapp_2', sub: 'outra-pessoa' }
  await voltar(url, { client_id: 'oaiapp_2' })
}

describe('revogação, registro, aviso e disco', () => {
  it('trocar de conta sem confirmação avisa, e as tentativas são espaçadas', async () => {
    await entrar()
    revogacao = () => json({}, 500)
    await outraContaEntra()
    expect(entrada.situacao()).toBe('conectado')
    expect(entrada.aviso()).toContain('não confirmou')
    expect(esperas).toHaveLength(2)
    expect(esperas[1]).toBeGreaterThan(esperas[0]!)
  })

  it('confirmada, nada a avisar', async () => {
    await entrar()
    await outraContaEntra()
    expect(entrada.aviso()).toBeNull()
    expect(esperas).toEqual([])
  })

  it('há registro depois de entrar, e continua depois de sair', async () => {
    expect(await entrada.registrada()).toBe(false)
    await entrar()
    await entrada.sair()
    expect(await entrada.registrada()).toBe(true)
  })

  it('o aviso do arquivo ilegível some depois de uma entrada que deu certo', async () => {
    await writeFile(join(pasta, 'chatgpt.json'), '{estragado')
    await entrada.conectada()
    expect(entrada.aviso()).toBeTruthy()
    await entrar()
    expect(entrada.aviso()).toBeNull()
  })

  it('token renovado que não vai para o disco fica na memória, e a pessoa é avisada', async () => {
    await entrar()
    discoCheio = true
    agora += 3590_000
    expect(await entrada.tokenValido()).toBe('ACESSO-2')
    expect(entrada.aviso()).toContain('gravar')
    expect(await entrada.tokenValido()).toBe('ACESSO-2')
    expect(trocas().filter((p) => p.corpo.get('grant_type') === 'refresh_token')).toHaveLength(1)
    expect((await guardado()).tokens.acesso).toBe('ACESSO-1')
    discoCheio = false
    agora += 3600_000
    await entrada.tokenValido()
    expect(trocas().at(-1)!.corpo.get('refresh_token')).toBe('RENOVA-2')
    expect(entrada.aviso()).toBeNull()
    expect((await guardado()).tokens.acesso).toBe('ACESSO-2')
  })
})
