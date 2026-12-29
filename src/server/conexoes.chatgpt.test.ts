// A conexão da OpenAI pelo "Entrar com ChatGPT", com a entrada falsa.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { criarConexoes } from './conexoes'
import type { EntradaChatGPT } from './chatgpt'

let pasta: string
let token: string | null
let entrada: EntradaChatGPT
let aoConectar: () => Promise<void>
const testes = { claude: vi.fn(), openai: vi.fn() }

beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'hub-conexao-'))
  token = 'ACESSO'
  entrada = {
    comecar: vi.fn(), situacao: () => 'parado', motivo: () => null, cancelar: vi.fn(), conectada: async () => !!token,
    tokenValido: async () => token, recusar: vi.fn(), aviso: () => null, registrada: async () => true, modelos: vi.fn(async () => (token ? ['gpt-da-conta'] : [])), sair: vi.fn(async () => ({ confirmada: false })),
  }
})
afterEach(() => rm(pasta, { recursive: true, force: true }))

const criar = () =>
  criarConexoes(pasta, testes, (o) => {
    aoConectar = o.aoConectar!
    return entrada
  })

describe('a conexão pelo ChatGPT', () => {
  it('entra como login da OpenAI, sem chave, e passa a ser usada com o modelo da conta', async () => {
    const c = criar()
    await c.salvarChave('openai', 'sk-proj-chave-que-vai-sair-1234')
    await aoConectar()
    expect(await c.listar()).toEqual([{ provedor: 'openai', modo: 'login', final: null, ativa: true }])
    const chamar = await c.chamarAtiva()
    expect([chamar?.provedor, chamar?.modelo]).toEqual(['openai', 'plano:gpt-da-conta'])
    expect(await c.testar('openai')).toEqual({ ok: true, valor: null })
    expect(testes.openai).not.toHaveBeenCalled()
  })

  it('a chave guardada só é trocada quando a entrada dá certo: começar e cancelar não mexem nela', async () => {
    const c = criar()
    await c.salvarChave('openai', 'sk-proj-chave-que-fica-1234')
    await c.chatgpt!.comecar({ outraConta: true })
    await c.chatgpt!.cancelar()
    expect(await c.listar()).toEqual([{ provedor: 'openai', modo: 'chave', final: '1234', ativa: true }])
    expect(entrada.sair).not.toHaveBeenCalled()
  })

  it('login vencido: não há o que chamar, e o teste diz', async () => {
    const c = criar()
    await aoConectar()
    token = null
    expect(await c.chamarAtiva()).toBeNull()
    expect(await c.testar('openai')).toEqual({ ok: false, erro: 'sem-acesso' })
  })

  it('"Sair" e trocar por uma chave apagam os tokens', async () => {
    const c = criar()
    await aoConectar()
    expect(await c.remover('openai')).toEqual({ aviso: expect.stringContaining('ChatGPT') })
    expect(await c.listar()).toEqual([])
    await aoConectar()
    await c.salvarChave('openai', 'sk-proj-outra-chave-de-teste-9999')
    expect(entrada.sair).toHaveBeenCalledTimes(2)
  })
})

describe('itens da conexão pelo plano', () => {
  it('trocar o login por uma chave avisa se a saída não foi confirmada', async () => {
    const c = criar()
    await aoConectar()
    expect(await c.salvarChave('openai', 'sk-proj-outra-chave-de-teste-9999')).toEqual({ aviso: expect.stringContaining('ChatGPT') })
  })

  it.each([
    [['gpt-grande', 'gpt-6-luna'], 'plano:gpt-6-luna'],
    [['gpt-grande', 'gpt-x-mini'], 'plano:gpt-x-mini'],
    [['gpt-grande', 'gpt-outro'], 'plano:gpt-grande'],
  ])('com os modelos %j, a tarefa curta usa %s e não tem preço em dólares', async (lista, curto) => {
    entrada.modelos = async () => lista
    const c = criar()
    await aoConectar()
    expect((await c.chamarAtiva())?.curto?.modelo).toBe(curto)
  })
})
