import { afterEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../shared/exemplos'
import type { Aula, Legenda } from '../shared/tipos'
import { validarAula } from '../shared/validar'
import { FalhaIA, gerarAula, type ChamarIA, type RespostaIA } from './gerar'

const legenda: Legenda = {
  videoId: 'abcdefghijk',
  titulo: 'Parada cardíaca',
  duracao: 522,
  idioma: 'pt',
  temTempos: true,
  falas: [
    { inicio: 48, texto: 'SEGREDO DA LEGENDA' },
    { inicio: 500, texto: 'fim' },
  ],
}

const resposta = (mudancas: Partial<RespostaIA> = {}): RespostaIA => ({
  stopReason: 'end_turn',
  texto: JSON.stringify(aulaParada),
  uso: { entrada: 100, saida: 50 },
  ...mudancas,
})

/** Um `chamar` falso que devolve (ou lança) cada item na sua vez. */
function emSequencia(...respostas: (RespostaIA | Error)[]) {
  const correcoes: (string | undefined)[] = []
  const chamar: ChamarIA = async (_, aoReceber, correcao) => {
    const atual = respostas[correcoes.length]!
    correcoes.push(correcao)
    if (atual instanceof Error) throw atual
    // Em pedaços, para a marca "cenas" poder cair no meio de dois.
    for (let i = 0; i < atual.texto.length; i += 7) aoReceber(atual.texto.slice(i, i + 7))
    return atual
  }
  return { chamar, correcoes }
}

async function gerar(...respostas: (RespostaIA | Error)[]) {
  const { chamar, correcoes } = emSequencia(...respostas)
  const etapas: string[] = []
  const r = await gerarAula(legenda, (e) => etapas.push(e), chamar)
  return { r, etapas, correcoes }
}

const semFontes: Aula = { ...aulaParada, fontes: [], cenas: aulaParada.cenas.map((c) => ({ ...c, fonteIds: [] })) }
const esperada = validarAula(semFontes, legenda)
const semTempo = JSON.stringify({ ...aulaParada, cenas: aulaParada.cenas.map((c) => ({ ...c, inicio: null, fim: null })) })

afterEach(() => vi.restoreAllMocks())

describe('gerarAula', () => {
  it('resposta válida devolve a aula, o uso e avança as duas etapas uma vez', async () => {
    const { r, etapas, correcoes } = await gerar(resposta())
    expect(esperada.ok).toBe(true)
    expect(r).toEqual({ ...esperada, uso: { entrada: 100, saida: 50 } })
    expect(etapas).toEqual(['assuntos', 'diagramas'])
    expect(correcoes).toEqual([undefined])
  })

  it('não aceita fonte que a IA não recebeu', async () => {
    const { r } = await gerar(resposta())
    expect(r.ok && r.valor.fontes).toEqual([])
  })

  it.each([
    ['JSON inválido', resposta({ texto: '{"cenas": [' }), /JSON/],
    ['formato errado', resposta({ texto: '{"cenas": []}' }), /resumo/],
    ['schema_enforcement_failed', resposta({ stopReason: 'schema_enforcement_failed' }), /formato/],
    ['max_tokens', resposta({ stopReason: 'max_tokens' }), /incompleta/],
    ['cenas sem tempo', resposta({ texto: semTempo }), /sem tempo/],
  ])('%s: tenta mais uma vez, levando o erro', async (_, ruim, correcao) => {
    const { r, etapas, correcoes } = await gerar(ruim, resposta())
    expect(r.ok).toBe(true)
    expect(r.uso).toEqual({ entrada: 200, saida: 100 })
    expect(correcoes[1]).toMatch(correcao)
    expect(etapas).toEqual(['assuntos', 'diagramas'])
  })

  it('na segunda falha devolve resposta-invalida, com o uso das duas', async () => {
    const ruim = resposta({ texto: 'não é json' })
    const { r, correcoes } = await gerar(ruim, ruim, resposta())
    expect(r).toEqual({ ok: false, erro: 'resposta-invalida', uso: { entrada: 200, saida: 100 } })
    expect(correcoes).toHaveLength(2)
  })

  it('com falas marcadas no tempo, aula sem tempos é inválida mesmo que a legenda diga o contrário', async () => {
    const { chamar } = emSequencia(resposta({ texto: semTempo }), resposta({ texto: semTempo }))
    const r = await gerarAula({ ...legenda, temTempos: false }, () => {}, chamar)
    expect(r.ok).toBe(false)
  })

  it('refusal devolve recusada, sem repetir', async () => {
    const { r, correcoes } = await gerar(resposta({ stopReason: 'refusal', texto: '' }), resposta())
    expect(r).toMatchObject({ ok: false, erro: 'recusada', uso: { entrada: 100 } })
    expect(correcoes).toHaveLength(1)
  })

  it.each(['sem-acesso', 'sem-credito', 'limite', 'indisponivel'] as const)('FalhaIA "%s" é devolvida sem repetir', async (tipo) => {
    const { r, correcoes } = await gerar(new FalhaIA(tipo), resposta())
    expect(r).toEqual({ ok: false, erro: tipo, uso: { entrada: 0, saida: 0 } })
    expect(correcoes).toHaveLength(1)
  })

  it('erro inesperado vira indisponivel, sem registrar mensagem nem legenda', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { r } = await gerar(new TypeError('chave sk-123 SEGREDO DA LEGENDA'))
    expect(r).toMatchObject({ ok: false, erro: 'indisponivel' })
    expect(aviso.mock.calls.flat().join(' ')).toContain('TypeError')
    expect(aviso.mock.calls.flat().join(' ')).not.toMatch(/sk-123|SEGREDO/)
  })

  it('leva o sinal de interrupção à chamada e não repete depois dele', async () => {
    const parar = new AbortController()
    const sinais: unknown[] = []
    const chamar: ChamarIA = async (_, __, ___, sinal) => {
      sinais.push(sinal)
      parar.abort()
      return resposta({ texto: 'cortado' })
    }
    const r = await gerarAula(legenda, () => {}, chamar, parar.signal)
    expect(sinais).toEqual([parar.signal])
    expect(r).toMatchObject({ ok: false, erro: 'indisponivel', uso: { entrada: 100 } })
  })

  it.each([
    ['depois da última marca', { inicio: 30, fim: null }, [0, 100], /cena .*fora da legenda/],
    ['antes da primeira marca', null, [200, 500], /cena .*fora da legenda/],
  ])('cena que começa %s é recusada, mesmo sem duração', async (_, __, [de, ate], mensagem) => {
    const curta = { ...legenda, duracao: null, falas: [{ inicio: de!, texto: 'a' }, { inicio: ate!, texto: 'b' }] }
    const { chamar, correcoes } = emSequencia(resposta(), resposta())
    const r = await gerarAula(curta, () => {}, chamar)
    expect(r).toMatchObject({ ok: false, erro: 'resposta-invalida' })
    expect(correcoes[1]).toMatch(mensagem)
  })

  it.each([
    ['muito depois da última marca é recusado', 600, false],
    ['logo depois da última marca vale', 40, true],
  ])('sem duração, o fim de cena %s', async (_, sobra, vale) => {
    const primeira = aulaParada.cenas[0]!.inicio!
    const ultima = aulaParada.cenas.at(-1)!.inicio!
    const curta = { ...legenda, duracao: null, falas: [{ inicio: primeira, texto: 'a' }, { inicio: ultima, texto: 'b' }] }
    const cenas = aulaParada.cenas.map((c, i) => (i === aulaParada.cenas.length - 1 ? { ...c, fim: ultima + sobra } : c))
    const uma = resposta({ texto: JSON.stringify({ ...aulaParada, cenas }) })
    const { chamar, correcoes } = emSequencia(uma, uma)
    expect((await gerarAula(curta, () => {}, chamar)).ok).toBe(vale)
    if (!vale) expect(correcoes[1]).toMatch(/termina em .*fora da legenda/)
  })

  it('5 segundos de folga nas pontas da legenda', async () => {
    const primeira = aulaParada.cenas[0]!.inicio!
    const ultima = aulaParada.cenas.at(-1)!.inicio!
    const justa = { ...legenda, falas: [{ inicio: primeira + 5, texto: 'a' }, { inicio: ultima - 5, texto: 'b' }] }
    const { chamar } = emSequencia(resposta())
    expect((await gerarAula(justa, () => {}, chamar)).ok).toBe(true)
  })

  it('leva no máximo 8 erros, encurtados', async () => {
    const cenas = Array.from({ length: 20 }, (_, i) => ({ ...aulaParada.cenas[0]!, id: `${'x'.repeat(500)}${i}` }))
    const { correcoes } = await gerar(resposta({ texto: JSON.stringify({ ...aulaParada, cenas }) }), resposta())
    const linhasDaCorrecao = correcoes[1]!.split('\n')
    expect(linhasDaCorrecao).toHaveLength(8)
    for (const linha of linhasDaCorrecao) expect(linha.length).toBeLessThanOrEqual(201)
  })
})
