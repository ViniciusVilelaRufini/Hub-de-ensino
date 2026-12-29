// Sem rede: o `fetch` é falso e o emissor assina com um par de chaves daqui. O ouvinte é de verdade, em 127.0.0.1.
import { generateKeyPairSync, createSign } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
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
  renovacoes = () => json({ access_token: 'ACESSO-2', refresh_token: 'RENOVA-2', expires_in: 3600, scope: PLANO })
  revogacao = () => json({})
  entrada = criarEntradaChatGPT({ pasta, buscar, agora: () => agora, aoConectar: async () => void (conectou += 1) })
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
