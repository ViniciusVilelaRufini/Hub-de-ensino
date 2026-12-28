import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  aulaParabola,
  aulaParada,
  aulaRevolucao,
  legendaParabola,
  legendaParada,
  legendaRevolucao,
} from './exemplos'
import { AreaSchema, AulaSchema, NOMES_AREAS, type Aula, type Diagrama, type FonteArtigo } from './tipos'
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
  ['aulaRevolucao', aulaRevolucao, legendaRevolucao],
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
  it('citam o artigo só na cena dos cuidados depois da parada', () => {
    expect(aulaParada.fontes).toEqual([
      {
        id: 'jama-2019-1696',
        titulo: 'In-Hospital Cardiac Arrest: A Review',
        revista: 'JAMA',
        ano: 2019,
        url: 'https://doi.org/10.1001/jama.2019.1696',
        tipo: 'revisao',
      },
    ])
    expect(aulaParada.cenas.map((c) => [c.id, c.fonteIds])).toEqual([
      ['sinais', []],
      ['fv', []],
      ['massagem', []],
      ['assistolia', []],
      ['pulso', ['jama-2019-1696']],
    ])
    expect(aulaParabola.fontes).toEqual([])
    expect(aulaParabola.cenas.every((c) => c.fonteIds.length === 0)).toBe(true)
  })

  it('falam do assunto, sem afirmar o que um vídeo mostra', () => {
    expect(JSON.stringify([aulaParada, aulaParabola, aulaRevolucao])).not.toMatch(
      /v[íi]deo|s[ée]rie|epis[óo]dio|(essa|esta|nessa|nesta|na) cena|na tela|um paciente para|linha do meio/i,
    )
    expect(aulaParada.cenas[3]!.naVidaReal).toBe(
      'Na ficção, é comum um choque numa linha reta. Na vida real, a assistolia não leva choque: o tratamento é compressão e adrenalina.',
    )
  })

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

  it('trazem uma aula de história com linha do tempo, causas e comparação', () => {
    expect([aulaParada.materia, aulaParabola.materia, aulaRevolucao.materia]).toEqual([
      'saude',
      'matematica',
      'historia',
    ])
    expect(legendaRevolucao).toEqual({ duracao: 420, temTempos: true })
    expect([3, 4]).toContain(aulaRevolucao.cenas.length)
    for (const nivel of ['curioso', 'estudante'] as const) {
      expect(aulaRevolucao.cenas.map((c) => c.diagrama[nivel]?.tipo)).toEqual(
        expect.arrayContaining(['linha-do-tempo', 'causas', 'comparacao']),
      )
    }
    expect(aulaRevolucao.perguntas).toHaveLength(3)
    expect(aulaRevolucao.fontes).toEqual([])
    expect(JSON.stringify(aulaRevolucao)).not.toMatch(/v[íi]deo|na tela|imagem/i)
    expect(JSON.stringify(aulaRevolucao)).toMatch(/historiadores (divergem|discordam)/i)
  })

  it('cobrem os diagramas do design', () => {
    const usados = [...aulaParada.cenas, ...aulaParabola.cenas].flatMap((cena) =>
      Object.values(cena.diagrama).map((diagrama) => diagrama?.tipo),
    )
    expect(usados).toEqual(expect.arrayContaining(['ecg', 'passos', 'comparacao', 'funcao', 'conta']))
  })
})

describe('áreas', () => {
  it('têm, todas as 15, um nome em português para a tela', () => {
    expect(AreaSchema.options).toEqual([
      'saude',
      'matematica',
      'fisica',
      'quimica',
      'biologia',
      'historia',
      'geografia',
      'linguas',
      'literatura',
      'filosofia',
      'sociedade',
      'economia',
      'tecnologia',
      'artes',
      'outra',
    ])
    expect(Object.keys(NOMES_AREAS).sort()).toEqual([...AreaSchema.options].sort())
    expect(NOMES_AREAS.saude).toBe('Saúde')
    expect(NOMES_AREAS.historia).toBe('História')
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
      fontes: [],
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
  const etapa = { nome: 'n', descricao: 'd' }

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
    ['ciclo com 2 etapas', { tipo: 'ciclo', etapas: [etapa, etapa] }],
    ['ciclo com etapa em branco', { tipo: 'ciclo', etapas: [etapa, etapa, { nome: ' ', descricao: 'd' }] }],
    ['causas sem fato', { tipo: 'causas', causas: ['a'], fato: ' ', consequencias: ['b'] }],
    ['causas sem causa', { tipo: 'causas', causas: [], fato: 'f', consequencias: ['b'] }],
    ['causas sem consequência', { tipo: 'causas', causas: ['a'], fato: 'f', consequencias: [] }],
    ['classificação sem raiz', { tipo: 'classificacao', raiz: '', grupos: [{ nome: 'g', exemplos: ['e'] }] }],
    ['classificação sem grupos', { tipo: 'classificacao', raiz: 'r', grupos: [] }],
    [
      'classificação sem grupo aproveitável',
      { tipo: 'classificacao', raiz: 'r', grupos: [{ nome: ' ', exemplos: ['e'] }, { nome: 'g', exemplos: [] }] },
    ],
    ['trecho sem texto', { tipo: 'trecho', texto: ' ', notas: [{ parte: ' ', comentario: 'c' }] }],
    ['trecho sem notas', { tipo: 'trecho', texto: 'abc', notas: [] }],
    [
      'trecho sem nota que caiba no texto',
      {
        tipo: 'trecho',
        texto: 'Ser ou não ser',
        notas: [
          { parte: 'ser ou', comentario: 'maiúscula diferente' },
          { parte: '', comentario: 'sem parte' },
          { parte: 'não', comentario: ' ' },
        ],
      },
    ],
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
    { tipo: 'ciclo', etapas: [etapa, etapa, etapa] },
    { tipo: 'causas', causas: ['a'], fato: 'f', consequencias: ['b'] },
    { tipo: 'classificacao', raiz: 'Palavras', grupos: [{ nome: 'Verbos', exemplos: ['ser'] }] },
    { tipo: 'trecho', texto: 'Ser ou não ser', notas: [{ parte: 'não ser', comentario: 'a negação' }] },
  ])('mantém o diagrama $tipo bem preenchido', (diagrama) => {
    const aula = parada((a) => {
      a.cenas[0]!.diagrama.estudante = diagrama
    })
    expect(aceita(aula).cenas[0]!.diagrama.estudante).toEqual(diagrama)
  })

  const artigo = (id: string, url = `https://doi.org/${id}`, titulo = id): FonteArtigo => ({
    id,
    titulo,
    revista: 'Revista',
    ano: null,
    url,
    tipo: 'estudo',
  })

  it('tira da cena a fonte que não existe ou está repetida, sem recusar a aula', () => {
    const aula = parada((a) => {
      a.fontes = [artigo('um'), artigo('dois')]
      a.cenas[0]!.fonteIds = ['dois', 'nada', 'um', 'dois']
      a.cenas[1]!.fonteIds = ['um']
    })
    const valida = aceita(aula)
    expect(valida.cenas[0]!.fonteIds).toEqual(['dois', 'um'])
    expect(valida.cenas[1]!.fonteIds).toEqual(['um'])
    expect(valida.fontes).toEqual(aula.fontes)
  })

  it.each([
    'http://doi.org/x',
    'javascript:alert(1)',
    'data:text/html,oi',
    'doi.org/x',
    '',
  ])('tira a fonte com endereço "%s" e as citações dela', (url) => {
    const aula = parada((a) => {
      a.fontes = [artigo('ruim', url), artigo('boa')]
      a.cenas[0]!.fonteIds = ['ruim', 'boa']
    })
    const valida = aceita(aula)
    expect(valida.fontes).toEqual([artigo('boa')])
    expect(valida.cenas[0]!.fonteIds).toEqual(['boa'])
  })

  it('tira a fonte sem título e as citações dela', () => {
    const aula = parada((a) => {
      a.fontes = [artigo('vazia', 'https://a.org', '  '), artigo('boa')]
      a.cenas[0]!.fonteIds = ['vazia', 'boa']
    })
    const valida = aceita(aula)
    expect(valida.fontes).toEqual([artigo('boa')])
    expect(valida.cenas[0]!.fonteIds).toEqual(['boa'])
  })

  it('fica com a primeira de duas fontes com o mesmo id', () => {
    const aula = parada((a) => {
      a.fontes = [artigo('um', 'https://a.org', 'primeira'), artigo('um', 'https://b.org', 'segunda')]
      a.cenas[0]!.fonteIds = ['um']
    })
    const valida = aceita(aula)
    expect(valida.fontes).toEqual([artigo('um', 'https://a.org', 'primeira')])
    expect(valida.cenas[0]!.fonteIds).toEqual(['um'])
  })

  it('marca como de Estudante os itens do mapa e os cartões de cena só dele', () => {
    const aula = parada((a) => {
      a.mapa.ramos[2]!.itens[1]!.cenaId = 'massagem'
      a.mapa.ramos[2]!.itens[1]!.nome.curioso = ''
      for (const cartao of a.cartoes) cartao.soEstudante = false
    })
    const antes = structuredClone(aula)
    const valida = aceita(aula)

    const itens = valida.mapa.ramos.flatMap((ramo) => ramo.itens)
    expect(itens.filter((i) => i.cenaId === 'massagem').map((i) => i.soEstudante)).toEqual([true])
    expect(itens.find((i) => i.cenaId === 'sinais')!.soEstudante).toBe(false)
    expect(valida.cartoes.filter((c) => c.soEstudante).map((c) => c.cenaId)).toEqual(['massagem', 'massagem'])
    expect(aula).toEqual(antes)
  })

  it('tira do trecho só as notas que não apontam para um pedaço do texto', () => {
    const aula = parada((a) => {
      a.cenas[0]!.diagrama.estudante = {
        tipo: 'trecho',
        texto: 'Ser ou não ser',
        notas: [
          { parte: 'Ser', comentario: 'fica' },
          { parte: 'estar', comentario: 'sai' },
        ],
      }
    })
    expect(aceita(aula).cenas[0]!.diagrama.estudante).toEqual({
      tipo: 'trecho',
      texto: 'Ser ou não ser',
      notas: [{ parte: 'Ser', comentario: 'fica' }],
    })
  })

  it('tira da classificação só os grupos sem nome ou sem exemplos', () => {
    const aula = parada((a) => {
      a.cenas[0]!.diagrama.estudante = {
        tipo: 'classificacao',
        raiz: 'r',
        grupos: [
          { nome: 'fica', exemplos: ['e'] },
          { nome: '', exemplos: ['e'] },
          { nome: 'vazio', exemplos: [] },
          { nome: 'branco', exemplos: [' '] },
        ],
      }
    })
    expect(aceita(aula).cenas[0]!.diagrama.estudante).toEqual({
      tipo: 'classificacao',
      raiz: 'r',
      grupos: [{ nome: 'fica', exemplos: ['e'] }],
    })
  })

  it('não altera o objeto recebido', () => {
    const aula = parada((a) => {
      a.cenas.reverse()
      a.cenas[4]!.fim = 999
      a.cenas[0]!.diagrama.curioso = { tipo: 'passos', itens: [] }
      a.cenas[0]!.naVidaReal = ' '
      a.cenas[0]!.diagrama.estudante = {
        tipo: 'trecho',
        texto: 'abc',
        notas: [
          { parte: 'a', comentario: 'c' },
          { parte: 'z', comentario: 'c' },
        ],
      }
      a.glossario.push({ termo: '', significado: '' })
      a.fontes.push(artigo('x', 'http://x'), artigo('jama-2019-1696'))
      a.cenas[0]!.fonteIds = ['x', 'x']
    })
    const antes = structuredClone(aula)
    aceita(aula)
    aceita(aula, { duracao: null, temTempos: false })
    expect(aula).toEqual(antes)
  })
})
