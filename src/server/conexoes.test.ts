import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChaveInvalida, criarConexoes } from './conexoes'
import { FalhaIA } from './gerar'

/** Liga uma falha de leitura que não é "arquivo não existe". */
const falha = vi.hoisted(() => ({ leitura: false }))
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>()
  const readFile = (...args: Parameters<typeof real.readFile>) =>
    falha.leitura ? Promise.reject(Object.assign(new Error('sem permissão'), { code: 'EACCES' })) : real.readFile(...args)
  return { ...real, default: real, readFile }
})

const CLAUDE = 'sk-ant-api03-SEGREDO-claude-AAAA'
const OPENAI = 'sk-proj-SEGREDO-openai-BBBB'

let pasta: string
const testes = { claude: vi.fn(async (_: string | null) => {}), openai: vi.fn(async (_: string | null) => {}) }
const nova = () => criarConexoes(pasta, testes)
const arquivo = () => readFile(join(pasta, 'conexoes.json'), 'utf8')

beforeEach(async () => {
  pasta = join(await mkdtemp(join(tmpdir(), 'hub-')), '.hub-de-ensino')
  vi.clearAllMocks()
})
afterEach(async () => {
  await rm(join(pasta, '..'), { recursive: true, force: true })
})

describe('conexoes', () => {
  it('sem arquivo, não há conexão nem chamada ativa', async () => {
    expect(await nova().listar()).toEqual([])
    expect(await nova().chamarAtiva()).toBeNull()
  })

  it('lista só os 4 últimos caracteres; a primeira conectada fica ativa e sobrevive a reabrir', async () => {
    await nova().salvarChave('claude', `  ${CLAUDE}\n`)
    await nova().salvarChave('openai', OPENAI)
    const lista = await nova().listar()
    expect(lista).toEqual([
      { provedor: 'claude', modo: 'chave', final: 'AAAA', ativa: true },
      { provedor: 'openai', modo: 'chave', final: 'BBBB', ativa: false },
    ])
    expect(JSON.stringify(lista)).not.toContain('SEGREDO')
    expect(await arquivo()).toContain(CLAUDE)
    expect(await readdir(pasta)).toEqual(['conexoes.json'])
  })

  it('falha de leitura nunca sobrescreve o arquivo', async () => {
    await nova().salvarChave('claude', CLAUDE)
    const antes = await arquivo()
    falha.leitura = true
    await expect(nova().salvarChave('openai', OPENAI)).rejects.toThrow('sem permissão')
    await expect(nova().remover('claude')).rejects.toThrow('sem permissão')
    await expect(nova().listar()).rejects.toThrow('sem permissão')
    falha.leitura = false
    expect(await arquivo()).toBe(antes)
  })

  it.each(['salvar', 'remover'])('ao %s, apaga provisórios que sobraram com a chave', async (acao) => {
    await nova().salvarChave('claude', CLAUDE)
    await writeFile(join(pasta, 'conexoes.json.abc.tmp'), CLAUDE)
    if (acao === 'salvar') await nova().salvarChave('openai', OPENAI)
    else await nova().remover('claude')
    expect(await readdir(pasta)).toEqual(['conexoes.json'])
  })

  it('no login, diz se há chave nas variáveis do computador, sem o valor', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    vi.stubEnv('ANTHROPIC_AUTH_TOKEN', '')
    await nova().usarLogin('claude')
    expect((await nova().listar())[0]).not.toHaveProperty('chaveNoAmbiente')
    for (const nome of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN']) {
      vi.stubEnv(nome, CLAUDE)
      const lista = await nova().listar()
      expect(lista[0]).toMatchObject({ modo: 'login', chaveNoAmbiente: true })
      expect(JSON.stringify(lista)).not.toContain('SEGREDO')
      vi.stubEnv(nome, '')
    }
    vi.unstubAllEnvs()
  })

  it('gravações ao mesmo tempo não se apagam', async () => {
    const c = nova()
    await Promise.all([c.salvarChave('claude', CLAUDE), c.salvarChave('openai', OPENAI)])
    expect(await c.listar()).toHaveLength(2)
  })

  it('o login do Claude não tem final nem guarda segredo', async () => {
    await nova().usarLogin('claude')
    expect(await nova().listar()).toEqual([{ provedor: 'claude', modo: 'login', final: null, ativa: true }])
    expect(testes.claude).not.toHaveBeenCalled()
    await expect(nova().usarLogin('openai' as 'claude')).rejects.toThrow()
  })

  it('ativar troca a ativa; só vale para quem está conectado', async () => {
    const c = nova()
    await c.salvarChave('claude', CLAUDE)
    await expect(c.ativar('openai')).rejects.toThrow()
    await c.salvarChave('openai', OPENAI)
    await c.ativar('openai')
    expect((await c.listar()).map((x) => x.ativa)).toEqual([false, true])
  })

  it('remover apaga do arquivo; removendo a ativa, passa para a outra', async () => {
    const c = nova()
    await c.salvarChave('claude', CLAUDE)
    await c.salvarChave('openai', OPENAI)
    await c.remover('claude')
    expect(await arquivo()).not.toContain('claude-AAAA')
    expect(await c.listar()).toEqual([{ provedor: 'openai', modo: 'chave', final: 'BBBB', ativa: true }])
    await c.remover('openai')
    expect(await c.listar()).toEqual([])
    expect(await c.chamarAtiva()).toBeNull()
  })

  it.each(['{quebrado', 'null', '{"ativa":"claude","claude":{"modo":"magia"}}'])(
    'arquivo ilegível (%s) é guardado à parte e avisado, nunca gravado por cima',
    async (texto) => {
      await nova().salvarChave('claude', CLAUDE)
      await writeFile(join(pasta, 'conexoes.json'), texto)
      const conexoes = nova()
      expect(conexoes.aviso!()).toBeNull()
      expect(await conexoes.listar()).toEqual([])
      const [separado] = (await readdir(pasta)).filter((n) => n.startsWith('conexoes.json.corrompido-'))
      expect(await readFile(join(pasta, separado!), 'utf8')).toBe(texto)
      expect(conexoes.aviso!()).toContain(separado!)
      await conexoes.salvarChave('openai', OPENAI)
      expect(await conexoes.listar()).toHaveLength(1)
      expect(await readFile(join(pasta, separado!), 'utf8')).toBe(texto)
    },
  )

  it.each([
    ['claude', '   ', /Cole a chave/],
    ['claude', 'sk-ant-api03 SEGREDO quebrada', /espaços/],
    ['claude', 'sk-ant-SEGREDO\nabcdefgh', /espaços/],
    ['claude', 'sk-ant-SEGREDO-ção-abcdefgh', /caracteres/],
    ['openai', 'sk-curta', /curta/],
    ['openai', CLAUDE, /é do Claude/],
    ['claude', OPENAI, /é da OpenAI/],
  ] as const)('recusa chave de %s inválida, sem repeti-la no erro', async (provedor, chave, mensagem) => {
    const erro = await nova()
      .salvarChave(provedor, chave)
      .catch((e) => e)
    expect(erro).toBeInstanceOf(ChaveInvalida)
    expect(erro.message).toMatch(mensagem)
    expect(erro.message).not.toContain('SEGREDO')
    expect(await nova().listar()).toEqual([])
  })

  it('testar usa a chave guardada, ou nenhuma no login', async () => {
    const c = nova()
    await c.salvarChave('openai', OPENAI)
    await c.usarLogin('claude')
    expect(await c.testar('openai')).toEqual({ ok: true, valor: null })
    expect(await c.testar('claude')).toEqual({ ok: true, valor: null })
    expect(testes.openai).toHaveBeenCalledWith(OPENAI)
    expect(testes.claude).toHaveBeenCalledWith(null)
  })

  it('testar devolve o tipo da falha; sem conexão é sem-acesso', async () => {
    const c = nova()
    expect(await c.testar('claude')).toEqual({ ok: false, erro: 'sem-acesso' })
    await c.salvarChave('claude', CLAUDE)
    testes.claude.mockRejectedValueOnce(new FalhaIA('limite')).mockRejectedValueOnce(new Error(CLAUDE))
    expect(await c.testar('claude')).toEqual({ ok: false, erro: 'limite' })
    expect(await c.testar('claude')).toEqual({ ok: false, erro: 'indisponivel' })
  })

  it('chamarAtiva devolve a chamada do provedor ativo, com o modelo', async () => {
    const c = nova()
    await c.salvarChave('openai', OPENAI)
    expect((await c.chamarAtiva())?.modelo).toBe('gpt-6.3-astra')
    await c.usarLogin('claude')
    await c.ativar('claude')
    expect((await c.chamarAtiva())?.modelo).toBe('claude-opus-5-6')
  })
})

describe('chave do YouTube', () => {
  const YOUTUBE = 'AIzaSEGREDO-youtube-0123456789WXYZ'

  it('é guardada como as outras, sem virar uma conexão de IA', async () => {
    expect(await nova().chaveYoutube()).toBeNull()
    await nova().salvarChaveYoutube(` ${YOUTUBE}\n`)
    expect(await nova().chaveYoutube()).toBe(YOUTUBE)
    expect(await nova().listar()).toEqual([])
    await nova().salvarChave('claude', CLAUDE)
    expect(await nova().chaveYoutube()).toBe(YOUTUBE)
    await nova().removerYoutube()
    expect(await nova().chaveYoutube()).toBeNull()
    expect(await nova().listar()).toHaveLength(1)
  })

  it.each(['', 'curta', 'com espaço no meio dela inteira', CLAUDE, OPENAI])('recusa %j', async (ruim) => {
    await expect(nova().salvarChaveYoutube(ruim)).rejects.toThrow(ChaveInvalida)
  })
})
