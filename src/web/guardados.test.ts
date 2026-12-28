// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada, aulaRevolucao } from '../shared/exemplos'
import { guardados, type Guardado } from './guardados'

function guardado(videoId = 'aircAruvnKk', mudancas: Partial<Guardado> = {}): Guardado {
  return {
    legenda: {
      videoId,
      titulo: 'Parada cardíaca',
      duracao: 522,
      idioma: 'pt',
      temTempos: true,
      falas: [{ inicio: 48, texto: 'Ele não responde!' }],
    },
    aula: aulaParada,
    nivel: 'estudante',
    momento: 'ao-vivo',
    parouEm: 141.5,
    terminou: false,
    respostas: { 0: 2, 2: 1 },
    momentos: [{ id: 'm1', t: 140, cenaId: 'cena-que-sumiu', nota: 'rever', criadoEm: '2026-12-28T10:00:00.000Z' }],
    provedor: 'claude',
    atualizadoEm: '2026-12-28T10:00:00.000Z',
    ...mudancas,
  }
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('guardados', () => {
  it('salva e lê preservando tudo, com uma chave por vídeo', () => {
    const g = guardado()
    expect(guardados.salvar(g)).toBe(true)
    expect(guardados.ler('aircAruvnKk')).toEqual(g)
    expect(Object.keys(localStorage)).toEqual(['hub:v1:aircAruvnKk'])
  })

  it('salvar de novo substitui o registro do vídeo', () => {
    guardados.salvar(guardado())
    guardados.salvar(guardado('aircAruvnKk', { aula: aulaRevolucao, provedor: 'openai' }))
    expect(guardados.listar()).toHaveLength(1)
    expect(guardados.ler('aircAruvnKk')).toMatchObject({ provedor: 'openai', aula: { materia: 'historia' } })
  })

  it('devolve nulo para vídeo não guardado', () => {
    expect(guardados.ler('nuncaExistiu')).toBeNull()
  })

  it('lista do mais recente ao mais antigo, sem olhar outras chaves', () => {
    guardados.salvar(guardado('bbbbbbbbbbb', { atualizadoEm: '2026-12-27T10:00:00.000Z' }))
    guardados.salvar(guardado('ccccccccccc', { atualizadoEm: '2026-12-29T10:00:00.000Z' }))
    guardados.salvar(guardado('aaaaaaaaaaa'))
    localStorage.setItem('outra-coisa', 'x')
    localStorage.setItem('hub:v2:aaaaaaaaaaa', JSON.stringify(guardado()))
    expect(guardados.listar().map((g) => g.legenda.videoId)).toEqual(['ccccccccccc', 'aaaaaaaaaaa', 'bbbbbbbbbbb'])
  })

  it.each([
    ['não é JSON', '{quebrado'],
    ['é nulo', 'null'],
    ['não tem os campos', '{"aula":{}}'],
    ['tem área desconhecida', JSON.stringify(guardado('ddddddddddd', { aula: { ...aulaParada, materia: 'magia' as never } }))],
    ['é de outro vídeo', JSON.stringify(guardado('eeeeeeeeeee'))],
  ])('ignora o registro que %s, sem apagar nada', (_caso, texto) => {
    guardados.salvar(guardado())
    localStorage.setItem('hub:v1:ddddddddddd', texto)
    expect(guardados.ler('ddddddddddd')).toBeNull()
    expect(guardados.listar().map((g) => g.legenda.videoId)).toEqual(['aircAruvnKk'])
    expect(localStorage.getItem('hub:v1:ddddddddddd')).toBe(texto)
  })

  it('armazenamento cheio faz salvar devolver false', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError')
    })
    expect(guardados.salvar(guardado())).toBe(false)
  })

  it('não grava por cima um registro que não daria para ler', () => {
    guardados.salvar(guardado())
    expect(guardados.salvar(guardado('aircAruvnKk', { parouEm: Number.NaN }))).toBe(false)
    expect(guardados.ler('aircAruvnKk')?.parouEm).toBe(141.5)
  })

  it('antes de gravar por cima de um registro ilegível, guarda o texto cru à parte', () => {
    localStorage.setItem('hub:v1:aircAruvnKk', '{quebrado')
    expect(guardados.salvar(guardado())).toBe(true)
    expect(guardados.ler('aircAruvnKk')).toBeTruthy()
    const copia = Object.keys(localStorage).find((chave) => chave.startsWith('hub:copia:v1:aircAruvnKk:'))!
    expect(localStorage.getItem(copia)).toBe('{quebrado')
    expect(guardados.listar()).toHaveLength(1)
  })

  it('sem espaço para a cópia, não apaga o registro ilegível', () => {
    localStorage.setItem('hub:v1:aircAruvnKk', '{quebrado')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError')
    })
    expect(guardados.salvar(guardado())).toBe(false)
    expect(localStorage.getItem('hub:v1:aircAruvnKk')).toBe('{quebrado')
  })

  it('remover apaga também as cópias de registros ilegíveis daquele vídeo', () => {
    localStorage.setItem('hub:copia:v1:aircAruvnKk', 'a')
    localStorage.setItem('hub:copia:v1:aircAruvnKk:123', 'b')
    localStorage.setItem('hub:copia:v1:bbbbbbbbbbb:123', 'c')
    guardados.remover('aircAruvnKk')
    expect(Object.keys(localStorage)).toEqual(['hub:copia:v1:bbbbbbbbbbb:123'])
  })

  it('remove só o vídeo pedido', () => {
    guardados.salvar(guardado())
    guardados.salvar(guardado('bbbbbbbbbbb'))
    guardados.remover('aircAruvnKk')
    expect(guardados.listar().map((g) => g.legenda.videoId)).toEqual(['bbbbbbbbbbb'])
  })

  it.each([
    ['não existe', undefined],
    [
      'recusa o acesso',
      new Proxy({} as Storage, {
        get: () => {
          throw new DOMException('negado', 'SecurityError')
        },
      }),
    ],
  ])('não quebra quando o armazenamento %s', (_caso, armazenamento) => {
    vi.stubGlobal('localStorage', armazenamento)
    expect(guardados.listar()).toEqual([])
    expect(guardados.ler('aircAruvnKk')).toBeNull()
    expect(guardados.salvar(guardado())).toBe(false)
    expect(() => guardados.remover('aircAruvnKk')).not.toThrow()
  })
})
