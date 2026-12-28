import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { aulaParabola, aulaParada, legendaParabola, legendaParada } from './exemplos'
import { AulaSchema, type Aula, type Diagrama } from './tipos'
import { validarAula } from './validar'

/** Aula de parada cardíaca alterada, sem mexer no exemplo. */
function parada(mudar: (aula: Aula) => void): Aula {
  const aula = structuredClone(aulaParada)
  mudar(aula)
  return aula
}

function aceita(aula: Aula, legenda = legendaParada): Aula {
  const resultado = validarAula(aula, legenda)
  if (!resultado.ok) throw new Error(resultado.erro.join('; '))
  return resultado.valor
}

function erros(aula: Aula, legenda = legendaParada): string[] {
  const resultado = validarAula(aula, legenda)
  return resultado.ok ? [] : resultado.erro
}

const tempos = (aula: Aula) => aula.cenas.map(({ id, inicio, fim }) => [id, inicio, fim])

describe.each([
  ['aulaParada', aulaParada, legendaParada],
  ['aulaParabola', aulaParabola, legendaParabola],
] as const)('%s', (_nome, aula, legenda) => {
  it('tem o formato pedido e é aceita sem mudanças', () => {
    expect(AulaSchema.parse(aula)).toEqual(aula)
    expect(validarAula(aula, legenda)).toEqual({ ok: true, valor: aula })
  })

  it('escreve os termos do glossário como aparecem nas explicações', () => {
    const texto = aula.cenas.flatMap((cena) => Object.values(cena.explicacao)).join('\n')
    expect(aula.glossario.length).toBeGreaterThan(0)
    for (const { termo } of aula.glossario) expect(texto).toContain(termo)
  })

  it('tem 1 ou 2 cartões por cena', () => {
    for (const cena of aula.cenas) {
      const quantos = aula.cartoes.filter((cartao) => cartao.cenaId === cena.id).length
      expect([1, 2]).toContain(quantos)
    }
  })
})

describe('exemplos', () => {
  it('usam as cenas e os tempos combinados', () => {
    expect(tempos(aulaParada)).toEqual([
      ['sinais', 48, 110],
      ['fv', 135, 190],
      ['massagem', 220, 270],
      ['assistolia', 305, 370],
      ['pulso', 440, 500],
    ])
    expect(aulaParada.cenas.filter((c) => c.soEstudante).map((c) => c.id)).toEqual(['massagem'])
    expect(tempos(aulaParabola)).toEqual([
      ['equacao', 30, 80],
      ['delta', 105, 160],
      ['raizes', 180, 240],
    ])
    expect([legendaParada.duracao, legendaParabola.duracao]).toEqual([522, 365])
  })

  it('cobrem os diagramas do design', () => {
    const usados = [...aulaParada.cenas, ...aulaParabola.cenas].flatMap((cena) =>
      Object.values(cena.diagrama).map((diagrama) => diagrama?.tipo),
    )
    expect(usados).toEqual(expect.arrayContaining(['ecg', 'passos', 'comparacao', 'funcao', 'conta']))
  })
})

describe('AulaSchema', () => {
  it('pode ser pedido à IA como saída estruturada', () => {
    const esquema = JSON.stringify(z.toJSONSchema(AulaSchema))
    for (const proibido of ['oneOf', '$ref', 'propertyNames', '"additionalProperties":{']) {
      expect(esquema).not.toContain(proibido)
    }
    expect(() => zodOutputFormat(AulaSchema)).not.toThrow()
  })
})

describe('validarAula', () => {
  it('devolve as cenas em ordem', () => {
    const aula = parada((a) => a.cenas.reverse())
    expect(aceita(aula).cenas.map((c) => c.id)).toEqual(['sinais', 'fv', 'massagem', 'assistolia', 'pulso'])
  })

  it('corta o fim da cena que passa do começo da seguinte', () => {
    const aula = parada((a) => {
      a.cenas[0]!.fim = 200
    })
    expect(aceita(aula).cenas[0]!.fim).toBe(135)
  })

  it('corta o fim que passa da duração', () => {
    const aula = parada((a) => {
      a.cenas[4]!.fim = 9999
    })
    expect(aceita(aula).cenas[4]!.fim).toBe(522)
  })

  it('não corta pela duração quando ela é desconhecida', () => {
    const aula = parada((a) => {
      a.cenas[4]!.fim = 9999
    })
    expect(aceita(aula, { duracao: null, temTempos: true }).cenas[4]!.fim).toBe(9999)
  })

  it.each([
    ['começa depois da duração', 600, 700],
    ['começa antes de zero', -1, 40],
    ['termina antes de começar', 100, 90],
    ['termina quando começa', 100, 100],
    ['não tem começo', null, 100],
    ['não tem fim', 48, null],
    ['tem tempo que não é número', Number.NaN, 100],
  ])('recusa cena que %s', (_caso, inicio, fim) => {
    const aula = parada((a) => {
      a.cenas[0]!.inicio = inicio
      a.cenas[0]!.fim = fim
    })
    const lista = erros(aula)
    expect(lista).toHaveLength(1)
    expect(lista[0]).toContain('sinais')
  })

  it('recusa duas cenas que começam juntas', () => {
    const aula = parada((a) => {
      a.cenas[1]!.inicio = 48
    })
    expect(erros(aula)).toHaveLength(1)
  })

  it('sem tempos na legenda, zera todo começo e fim e mantém a ordem', () => {
    const aula = parada((a) => {
      a.cenas.reverse()
      a.cenas[0]!.inicio = -5
    })
    const valida = aceita(aula, { duracao: null, temTempos: false })
    expect(valida.cenas.map((c) => c.id)).toEqual(['pulso', 'assistolia', 'massagem', 'fv', 'sinais'])
    expect(valida.cenas.every((c) => c.inicio === null && c.fim === null)).toBe(true)
  })

  it('aceita uma aula sem nada para ensinar', () => {
    const vazia: Aula = {
      materia: 'outra',
      resumo: { curioso: '', estudante: '' },
      cenas: [],
      mapa: { raiz: '', ramos: [] },
      perguntas: [],
      glossario: [],
      cartoes: [],
    }
    expect(validarAula(vazia, legendaParada)).toEqual({ ok: true, valor: vazia })
  })

  it.each<[string, (a: Aula) => void]>([
    ['id de cena repetido', (a) => void a.cenas.push({ ...a.cenas[4]!, inicio: 505, fim: 510 })],
    ['id de cena em branco', (a) => void a.cenas.push({ ...a.cenas[4]!, id: ' ', inicio: 505, fim: 510 })],
    ['item do mapa sem cena', (a) => void (a.mapa.ramos[0]!.itens[0]!.cenaId = 'nada')],
    ['resposta certa fora das opções', (a) => void (a.perguntas[0]!.certa = 3)],
    ['resposta certa negativa', (a) => void (a.perguntas[0]!.certa = -1)],
    ['resposta certa quebrada', (a) => void (a.perguntas[0]!.certa = 0.5)],
    ['pergunta com uma opção só', (a) => void (a.perguntas[0]!.opcoes = ['única'])],
    ['opção em branco', (a) => void (a.perguntas[0]!.opcoes[1] = ' ')],
    ['pergunta em branco', (a) => void (a.perguntas[0]!.texto = '')],
    ['cartão sem cena', (a) => void (a.cartoes[0]!.cenaId = 'nada')],
    ['cartão com id repetido', (a) => void (a.cartoes[1]!.id = a.cartoes[0]!.id)],
    ['cartão sem verso', (a) => void (a.cartoes[0]!.verso = '  ')],
    ['resumo em branco', (a) => void (a.resumo.curioso = ' ')],
    ['título em branco', (a) => void (a.cenas[0]!.titulo.curioso = '')],
    ['explicação em branco', (a) => void (a.cenas[0]!.explicacao.estudante = ' ')],
    ['outro jeito em branco', (a) => void (a.cenas[0]!.outroJeito.curioso = '')],
    ['texto de Estudante em branco em cena só dele', (a) => void (a.cenas[2]!.explicacao.estudante = '')],
    ['centro do mapa em branco', (a) => void (a.mapa.raiz = ' ')],
    ['ramo sem nome', (a) => void (a.mapa.ramos[0]!.nome = '')],
    ['item do mapa sem nome', (a) => void (a.mapa.ramos[0]!.itens[0]!.nome.curioso = '')],
  ])('recusa %s', (_caso, mudar) => {
    expect(erros(parada(mudar))).toHaveLength(1)
  })

  it('aceita texto de Curioso em branco no que o Curioso nunca vê', () => {
    const aula = parada((a) => {
      const massagem = a.cenas[2]!
      massagem.titulo.curioso = ''
      massagem.explicacao.curioso = ''
      massagem.outroJeito.curioso = ''
      a.mapa.ramos[2]!.itens[2]!.nome.curioso = ''
    })
    expect(erros(aula)).toEqual([])
  })

  it('lista todos os problemas de uma vez', () => {
    const aula = parada((a) => {
      a.cenas[0]!.fim = 10
      a.perguntas[0]!.certa = 9
      a.cartoes[0]!.cenaId = 'nada'
    })
    expect(erros(aula)).toHaveLength(3)
  })

  it('tira do glossário o termo repetido e a entrada em branco', () => {
    const aula = parada((a) => {
      a.glossario = [
        { termo: 'Assistolia', significado: 'primeiro' },
        { termo: ' assistolia ', significado: 'repetido' },
        { termo: ' ', significado: 'sem termo' },
        { termo: 'perfusão', significado: '' },
        { termo: 'perfusão', significado: 'passagem de sangue pelos tecidos' },
      ]
    })
    expect(aceita(aula).glossario).toEqual([
      { termo: 'Assistolia', significado: 'primeiro' },
      { termo: 'perfusão', significado: 'passagem de sangue pelos tecidos' },
    ])
  })

  it('tira o aviso "Na vida real" em branco', () => {
    const aula = parada((a) => {
      a.cenas[1]!.naVidaReal = '  '
    })
    expect(aceita(aula).cenas[1]!.naVidaReal).toBeNull()
  })

  const funcao: Extract<Diagrama, { tipo: 'funcao' }> = {
    tipo: 'funcao',
    forma: 'quadratica',
    a: 1,
    b: -4,
    c: 3,
    xMin: -1,
    xMax: 5,
    marcarRaizes: true,
  }
  const lado = { titulo: 'A', pontos: ['um'] }

  it.each<[string, Diagrama]>([
    ['xMin igual a xMax', { ...funcao, xMin: 5 }],
    ['xMin maior que xMax', { ...funcao, xMin: 9 }],
    ['número infinito', { ...funcao, a: Number.POSITIVE_INFINITY }],
    ['número ausente', { ...funcao, xMax: Number.NaN }],
    ['passos sem itens', { tipo: 'passos', itens: [] }],
    ['passo em branco', { tipo: 'passos', itens: ['um', ' '] }],
    ['comparação sem pontos', { tipo: 'comparacao', esquerda: lado, direita: { titulo: 'B', pontos: [] } }],
    ['ecg sem traçados', { tipo: 'ecg', tracados: [] }],
    ['conta sem linhas', { tipo: 'conta', linhas: [], resultado: '4' }],
    ['conta sem resultado', { tipo: 'conta', linhas: ['2 + 2'], resultado: '' }],
    ['partes vazias', { tipo: 'partes', todo: 'Coração', partes: [] }],
    ['linha do tempo vazia', { tipo: 'linha-do-tempo', eventos: [] }],
  ])('troca por nulo o diagrama com %s, sem recusar a aula', (_caso, diagrama) => {
    const aula = parada((a) => {
      a.cenas[0]!.diagrama.estudante = diagrama
    })
    const valida = aceita(aula)
    expect(valida.cenas[0]!.diagrama.estudante).toBeNull()
    expect(valida.cenas[0]!.diagrama.curioso).toEqual(aulaParada.cenas[0]!.diagrama.curioso)
  })

  it.each<Diagrama>([
    funcao,
    { tipo: 'comparacao', esquerda: lado, direita: lado },
    { tipo: 'partes', todo: 'Coração', partes: [{ nome: 'Átrio', descricao: 'recebe o sangue' }] },
    { tipo: 'linha-do-tempo', eventos: [{ quando: '0 min', oque: 'parada' }] },
  ])('mantém o diagrama $tipo bem preenchido', (diagrama) => {
    const aula = parada((a) => {
      a.cenas[0]!.diagrama.estudante = diagrama
    })
    expect(aceita(aula).cenas[0]!.diagrama.estudante).toEqual(diagrama)
  })

  it('não altera o objeto recebido', () => {
    const aula = parada((a) => {
      a.cenas.reverse()
      a.cenas[4]!.fim = 999
      a.cenas[0]!.diagrama.curioso = { tipo: 'passos', itens: [] }
      a.cenas[0]!.naVidaReal = ' '
      a.glossario.push({ termo: '', significado: '' })
    })
    const antes = structuredClone(aula)
    aceita(aula)
    aceita(aula, { duracao: null, temTempos: false })
    expect(aula).toEqual(antes)
  })
})
