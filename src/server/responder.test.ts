import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada, aulaRevolucao } from '../shared/exemplos'
import { criarAcervo } from './acervo'
import type { Artigo } from './artigos'
import { FalhaIA } from './gerar'
import { INSTRUCOES } from './instrucoes'
import { INSTRUCOES_DA_RESPOSTA, responder, type PerguntarIA } from './responder'

const artigo: Artigo = {
  id: 'oa-1', titulo: 'Juros e inflação', revista: 'Revista', ano: 2024, url: 'https://doi.org/10.1/x',
  tipo: 'revisao', resumo: 'RESUMO DO ARTIGO', doi: null, gratuito: true, citacoes: 1,
}
const corpo = {
  titulo: 'Juros compostos',
  materia: 'matematica',
  explicacao: { curioso: 'Juro que rende juro.', estudante: 'Capitalização composta.' },
  diagrama: { curioso: { tipo: 'passos', itens: ['Depositar', 'Render', 'Render de novo'] }, estudante: null },
  glossario: [{ termo: 'juro', significado: 'preço do dinheiro' }],
  cartoes: [{ frente: 'O que é?', verso: 'Juro sobre juro.', soEstudante: false }],
  artigoIds: ['oa-1', 'inventado'],
  fontesUsadas: ['https://www.bcb.gov.br/juros', 'https://inventada.example/pagina', 'http://sem-https.example/a'],
  emergencia: 'nenhuma',
}
const paginas = [
  { titulo: 'Banco Central', url: 'https://www.bcb.gov.br/juros' },
  { titulo: 'Não usada', url: 'https://www.gov.br/outra' },
  { titulo: 'Sem https', url: 'http://sem-https.example/a' },
]
const uso = { entrada: 100, saida: 50 }

let pasta: string
let acervo: ReturnType<typeof criarAcervo>
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'hub-resposta-'))
  acervo = criarAcervo(pasta, 'v1')
})
afterEach(() => rm(pasta, { recursive: true, force: true }))

const ia = (texto: unknown = corpo, achadas = paginas, stopReason = 'end_turn') =>
  vi.fn<PerguntarIA>(async () => ({ stopReason, texto: JSON.stringify(texto), uso: { ...uso }, paginas: achadas, buscas: 2 }))
const buscar = vi.fn(async () => ({ ok: true as const, valor: [artigo] }))
const perguntar = (q: string, chamar: PerguntarIA | null, extra: { deNovo?: boolean; contexto?: { videoId: string; cenaId: string | null } | null } = {}) =>
  responder(q, extra.contexto ?? null, { acervo, perguntar: chamar, provedor: 'claude', buscar }, { deNovo: extra.deNovo })

describe('responder', () => {
  it('só aceita endereços https que a pesquisa devolveu; artigos vêm primeiro', async () => {
    const chamar = ia()
    const r = await perguntar('como funcionam os juros compostos?', chamar)
    expect(r).toMatchObject({ ok: true, valor: { origem: 'internet', emergencia: false, materia: 'matematica' }, uso, buscas: 2 })
    expect(r.ok && r.valor.fontes.map((f) => f.url)).toEqual(['https://doi.org/10.1/x', 'https://www.bcb.gov.br/juros'])
    expect(r.ok && r.valor.fontes[0]).toMatchObject({ revista: 'Revista', tipo: 'revisao' })
    expect(JSON.stringify(r)).not.toContain('RESUMO DO ARTIGO')
    expect(chamar.mock.calls[0]![0].artigos).toEqual([artigo])
  })

  it('sem fonte, a origem é a IA', async () => {
    const r = await perguntar('o que é juro', ia({ ...corpo, artigoIds: [], fontesUsadas: ['https://inventada.example'] }))
    expect(r).toMatchObject({ ok: true, valor: { origem: 'ia', fontes: [] } })
  })

  it('pergunta repetida não chama a IA; "Pesquisar de novo" chama', async () => {
    const chamar = ia()
    await perguntar('Como funcionam os juros compostos?', chamar)
    const de_novo = await perguntar('como funciona o juro composto', ia())
    const repetida = await perguntar('como funcionam os juros compostos', chamar)
    expect(chamar).toHaveBeenCalledTimes(1)
    expect(repetida).toMatchObject({ ok: true, valor: { origem: 'internet', reaproveitada: true, titulo: 'Juros compostos' } })
    expect(repetida.ok && repetida.valor.fontes).toHaveLength(2)
    expect(repetida).not.toHaveProperty('uso')
    expect(de_novo.ok).toBe(true)
    await perguntar('como funcionam os juros compostos', chamar, { deNovo: true })
    expect(chamar).toHaveBeenCalledTimes(2)
  })

  it('o que está no acervo responde sem IA; de novo, a IA recebe no máximo 5 trechos', async () => {
    const legenda = { videoId: 'bbbbbbbbbbb', titulo: 't', duracao: 420, idioma: 'pt', temTempos: true, falas: [] }
    await acervo.guardar(aulaRevolucao, legenda)
    const temas = aulaRevolucao.cenas.map((c) => c.titulo.estudante)
    const q = `explique ${temas[0]}`
    const gratis = await perguntar(q, null)
    expect(gratis).toMatchObject({ ok: true, valor: { origem: 'hub', videoId: 'bbbbbbbbbbb', titulo: temas[0] } })
    const chamar = ia()
    await acervo.guardar(aulaParada, { ...legenda, videoId: 'ddddddddddd' })
    const todos = [...temas, ...aulaParada.cenas.map((c) => c.titulo.estudante)]
    expect((await acervo.buscar(todos.join(' e '), 20)).length).toBeGreaterThan(5)
    await perguntar(todos.join(' e '), chamar, { deNovo: true, contexto: { videoId: 'bbbbbbbbbbb', cenaId: null } })
    const { trechos } = chamar.mock.calls[0]![0]
    expect(trechos).toHaveLength(5)
  })

  it('emergência é marcada sem depender da IA', async () => {
    const r = await perguntar('meu pai não está respirando', ia())
    expect(r).toMatchObject({ ok: true, valor: { emergencia: true } })
  })

  it('sem conexão, recusa, corte, resposta torta e falha', async () => {
    expect(await perguntar('a', null)).toEqual({ ok: false, erro: 'sem-conexao' })
    expect(await perguntar('b', ia(corpo, paginas, 'refusal'))).toMatchObject({ ok: false, erro: 'recusada', uso })
    expect(await perguntar('c', ia(corpo, paginas, 'max_tokens'))).toMatchObject({ ok: false, erro: 'resposta-invalida' })
    expect(await perguntar('d', ia({ titulo: 'só isto' }))).toMatchObject({ ok: false, erro: 'resposta-invalida', uso })
    const falha = vi.fn<PerguntarIA>(async () => Promise.reject(new FalhaIA('limite')))
    expect(await perguntar('e', falha)).toMatchObject({ ok: false, erro: 'limite' })
  })

  it('a falha das bases de artigos não impede a resposta', async () => {
    buscar.mockRejectedValueOnce(new Error('x'))
    expect((await perguntar('f', ia())).ok).toBe(true)
  })

  it('remover o vídeo esquece as dúvidas dele', async () => {
    const contexto = { videoId: 'ccccccccccc', cenaId: null }
    const chamar = ia()
    await perguntar('dúvida do vídeo', chamar, { contexto })
    await acervo.esquecerVideo('ccccccccccc')
    await perguntar('dúvida do vídeo', chamar, { contexto })
    expect(chamar).toHaveBeenCalledTimes(2)
  })
})

describe('citações no texto', () => {
  const com = (curioso: string, estudante: string, fontesUsadas: string[] = []) =>
    ia({ ...corpo, artigoIds: [], fontesUsadas, explicacao: { curioso, estudante }, glossario: [{ termo: 'juro', significado: 'preço [[https://www.gov.br/outra]]' }] })

  it('a marca de uma página da pesquisa vira o número da fonte; a inventada some', async () => {
    const r = await perguntar(
      'citar um',
      com(
        'Rende juro [[https://www.bcb.gov.br/juros]]. Outra [[https://inventada.example/x]] frase ([gov](https://www.gov.br/outra)).',
        'Sem marca https://solto.example aqui [link](http://sem-https.example/a).',
      ),
    )
    if (!r.ok) throw new Error(r.erro)
    expect(r.valor.fontes.map((f) => f.url)).toEqual(['https://www.bcb.gov.br/juros', 'https://www.gov.br/outra'])
    expect(r.valor.explicacao.curioso).toBe('Rende juro ⟦1⟧. Outra frase ⟦2⟧.')
    expect(r.valor.explicacao.estudante).toBe('Sem marca aqui link.')
    expect(r.valor.glossario[0]!.significado).toBe('preço')
    expect(r.valor.origem).toBe('internet')
  })

  it('o que a IA escreve com os colchetes do hub não vira citação', async () => {
    const r = await perguntar('citar dois', com('Veja ⟦1⟧ isto', 'ok'))
    expect(r.ok && r.valor.explicacao.curioso).toBe('Veja 1 isto')
  })
})

describe('a chave da resposta guardada', () => {
  it.each([
    ['o que é π?', 'o que é λ?'],
    ['derive x²', 'derive x³'],
    ['derive x²', 'derive x2'],
    ['o que é C++?', 'o que é C#?'],
    ['quanto é 2+2', 'quanto é 2-2'],
    ['quanto é 5!', 'quanto é 5'],
  ])('%s e %s não dividem a resposta', async (uma, outra) => {
    const chamar = ia()
    await perguntar(uma, chamar)
    await perguntar(outra, chamar)
    expect(chamar).toHaveBeenCalledTimes(2)
  })

  it('maiúsculas, espaços e a pontuação do fim não mudam a pergunta', async () => {
    const chamar = ia()
    await perguntar('O que é   juro composto?', chamar)
    await perguntar('  o que é juro composto ', chamar)
    await perguntar('o que é juro composto?!', chamar)
    expect(chamar).toHaveBeenCalledTimes(1)
  })
})

describe('a resposta reaproveitada', () => {
  it('mantém a origem com que nasceu e avisa que é reaproveitada', async () => {
    const chamar = ia({ ...corpo, artigoIds: [], fontesUsadas: [] })
    const nova = await perguntar('pergunta sem fonte', chamar)
    expect(nova.ok && nova.valor.reaproveitada).toBeFalsy()
    const outra = await perguntar('pergunta sem fonte', chamar)
    expect(outra).toMatchObject({ ok: true, valor: { origem: 'ia', fontes: [], reaproveitada: true } })
  })

  it('o tema de suicídio não conta como emergência', async () => {
    const r = await perguntar('o que leva alguém ao suicídio?', ia())
    expect(r).toMatchObject({ ok: true, valor: { emergencia: false } })
  })
})

describe('com o aviso inteiro na tela', () => {
  const legenda = { videoId: 'bbbbbbbbbbb', titulo: 't', duracao: 420, idioma: 'pt', temTempos: true, falas: [] }

  it('pedido de método não vai à IA, nem a artigos, nem a temas guardados', async () => {
    buscar.mockClear()
    const chamar = ia()
    const r = await perguntar('como se matar', chamar)
    expect(r).toEqual({ ok: false, erro: 'recusada' })
    expect(chamar).not.toHaveBeenCalled()
    expect(buscar).not.toHaveBeenCalled()
  })

  it('pedido de ajuda não recebe tema do hub nem resposta guardada, e não busca artigos', async () => {
    await acervo.guardar(aulaRevolucao, legenda)
    buscar.mockClear()
    const q = `quero morrer ${aulaRevolucao.cenas[0]!.titulo.estudante}`
    const chamar = ia()
    const r = await perguntar(q, chamar)
    expect(r).toMatchObject({ ok: true, valor: { emergencia: true, fontes: [expect.objectContaining({ url: 'https://www.bcb.gov.br/juros' })] } })
    expect(chamar.mock.calls[0]![0]).toMatchObject({ artigos: [], trechos: [] })
    expect(buscar).not.toHaveBeenCalled()
    await perguntar(q, chamar)
    expect(chamar).toHaveBeenCalledTimes(2)
    expect(await perguntar(q, null)).toEqual({ ok: false, erro: 'sem-conexao' })
  })

  it('a marca de emergência da IA vale mesmo quando as regras não viram nada, também na reaproveitada', async () => {
    const chamar = ia({ ...corpo, emergencia: 'cvv' })
    const r = await perguntar('uma frase que as regras não pegam', chamar)
    expect(r).toMatchObject({ ok: true, valor: { emergencia: true, aviso: 'cvv' } })
    expect(await perguntar('uma frase que as regras não pegam', chamar)).toMatchObject({ ok: true, valor: { emergencia: true, aviso: 'cvv', reaproveitada: true } })
  })

  it('as instruções proíbem métodos e pedem a marca', () => {
    expect(INSTRUCOES_DA_RESPOSTA).toMatch(/NUNCA descreva métodos.*suicídio/s)
    expect(INSTRUCOES_DA_RESPOSTA).toContain('"emergencia"')
  })
})

describe('o que a resposta guarda e o que tira', () => {
  it('endereços saem da prosa; o código dos diagramas fica como veio', async () => {
    const trecho = { tipo: 'trecho', texto: 'url = "https://exemplo.dev/api"\n    if ok  ?  1 : 0', notas: [{ parte: 'url = "https://exemplo.dev/api"', comentario: 'veja www.exemplo.dev/doc aqui' }] }
    const conta = { tipo: 'conta', linhas: ['a  =  1', 'ok ? 1 : 0'], resultado: '1' }
    const r = await perguntar(
      'código',
      ia({ ...corpo, artigoIds: [], fontesUsadas: [], explicacao: { curioso: 'Veja www.exemplo.dev/pagina agora.', estudante: 'a  :  b fica' }, diagrama: { curioso: trecho, estudante: conta } }),
    )
    if (!r.ok) throw new Error(r.erro)
    expect(r.valor.explicacao).toEqual({ curioso: 'Veja agora.', estudante: 'a  :  b fica' })
    expect(r.valor.diagrama.curioso).toEqual({ ...trecho, notas: [{ parte: trecho.notas[0]!.parte, comentario: 'veja aqui' }] })
    expect(r.valor.diagrama.estudante).toEqual(conta)
  })

  it('sem marca da IA, nenhum número é posto no parágrafo', async () => {
    const r = await perguntar('sem marca', ia({ ...corpo, artigoIds: [] }))
    expect(r.ok && r.valor.fontes).toHaveLength(1)
    expect(r.ok && r.valor.explicacao.curioso).toBe(corpo.explicacao.curioso)
  })

  it.each([
    ['o que é Co', 'o que é CO'],
    ['quanto vale 1 mW', 'quanto vale 1 MW'],
  ])('%s e %s não são a mesma pergunta', async (uma, outra) => {
    const chamar = ia()
    await perguntar(uma, chamar)
    await perguntar(outra, chamar)
    expect(chamar).toHaveBeenCalledTimes(2)
  })

  it('as buscas de uma chamada que falhou contam', async () => {
    const falha = vi.fn<PerguntarIA>(async () => Promise.reject(new FalhaIA('limite', uso, 3)))
    expect(await perguntar('falhou depois de buscar', falha)).toEqual({ ok: false, erro: 'limite', uso, buscas: 3 })
  })
})

describe('quando a IA marca emergência', () => {
  it('diagrama, termos e cartões saem', async () => {
    const r = await perguntar('uma pergunta que as regras não viram', ia({ ...corpo, emergencia: 'cvv' }))
    expect(r.ok && r.valor).toMatchObject({ aviso: 'cvv', diagrama: { curioso: null, estudante: null }, glossario: [], cartoes: [] })
  })

  it('a aula também não escreve método de autolesão', () => {
    expect(INSTRUCOES).toMatch(/NUNCA descreva métodos, meios, quantidades ou doses de suicídio ou autolesão/)
  })
})
