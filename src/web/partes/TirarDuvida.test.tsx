// @vitest-environment jsdom
import { AVISOS } from '../../shared/emergencia'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaRevolucao } from '../../shared/exemplos'
import { aulaPronta } from '../../shared/aulaPronta'
import type { RespostaEstudo } from '../../shared/tipos'
import { TirarDuvida } from './TirarDuvida'
import { guardarCartoesDaResposta } from '../cartoesDeResposta'
import { memoria } from '../memoria'
import { cartoesDisponiveis } from '../revisaoDeHoje'

const cena = aulaRevolucao.cenas[1]!
const resposta: RespostaEstudo = {
  titulo: 'Juros <b>compostos</b>', materia: 'matematica',
  explicacao: { curioso: 'Juro que rende juro.', estudante: 'Capitalização composta.' },
  diagrama: { curioso: { tipo: 'passos', itens: ['Depositar', 'Render'] }, estudante: null },
  glossario: [{ termo: 'juro', significado: 'preço do dinheiro' }], cartoes: [],
  fontes: [{ titulo: 'Banco Central', url: 'https://www.bcb.gov.br/juros' }],
  origem: 'internet', emergencia: false,
}

let pedidos: { corpo: any; sinal: AbortSignal; responder: (dados: unknown) => void }[]
beforeEach(() => {
  pedidos = []
  vi.stubGlobal('fetch', (_: string, o: RequestInit) =>
    new Promise<Response>((pronto, falhou) => {
      o.signal?.addEventListener('abort', () => falhou(new DOMException('cancelado', 'AbortError')))
      pedidos.push({ corpo: JSON.parse(String(o.body)), sinal: o.signal!, responder: (d) => pronto(new Response(JSON.stringify(d))) })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const legenda = { videoId: 'abcdefghijk', titulo: 'O vídeo', duracao: 600, idioma: 'pt', temTempos: true, falas: [{ inicio: 0, texto: 'oi' }] }
const video = { pausar: vi.fn(() => true), retomar: vi.fn(), irPara: vi.fn() }
const abrir = () => {
  vi.clearAllMocks()
  return render(
    <TirarDuvida videoId="abcdefghijk" legenda={legenda} t={42} aula={aulaRevolucao} temTempos cenaId={cena.id} nivel="curioso" video={video} />,
  )
}
const campo = () => screen.getByRole('textbox', { name: 'Tirar dúvida' })
const escrever = (texto: string) => fireEvent.change(campo(), { target: { value: texto } })
const enviar = () => fireEvent.click(screen.getByRole('button', { name: 'Tirar dúvida' }))
const chegar = async (dados: unknown) => act(async () => pedidos.at(-1)!.responder(dados))

describe('Tirar dúvida', () => {
  it('o campo pausa o vídeo e oferece continuar', () => {
    abrir()
    fireEvent.focus(campo())
    expect(video.pausar).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar o vídeo' }))
    expect(video.retomar).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Continuar o vídeo' })).toBeNull()
  })

  it('avisa antes do clique que a IA é cobrada; campo vazio não pede', () => {
    abrir()
    expect(screen.getByText(/conta de IA.*cobrad/)).toBeTruthy()
    enviar()
    expect(pedidos).toEqual([])
    expect(screen.getByText('Escreva a sua dúvida.')).toBeTruthy()
  })

  it('dúvida que a aula responde não chama ninguém e leva à cena', () => {
    abrir()
    escrever(cena.titulo.estudante)
    enviar()
    expect(pedidos).toEqual([])
    expect(screen.getByText(/Nesta aula/)).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: /Ver no vídeo/ })[0]!)
    expect(video.irPara).toHaveBeenCalledWith(cena.inicio)
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar à IA mesmo assim' }))
    expect(pedidos).toHaveLength(1)
  })

  it('dois cliques, uma chamada; a resposta mostra origem, diagrama, fonte e custo', async () => {
    abrir()
    escrever('como rende a poupança hoje')
    enviar()
    enviar()
    expect(pedidos).toHaveLength(1)
    expect(pedidos[0]!.corpo).toMatchObject({ pergunta: 'como rende a poupança hoje', contexto: { videoId: 'abcdefghijk', cenaId: cena.id }, deNovo: false })
    await chegar({ ok: true, valor: resposta, custo: 0.0312 })
    expect(screen.getByRole('heading', { name: 'Juros <b>compostos</b>' })).toBeTruthy()
    expect(screen.getByText('Da internet')).toBeTruthy()
    expect(screen.getByText('Depositar')).toBeTruthy()
    const fonte = screen.getByRole('link', { name: 'Banco Central' })
    expect([fonte.getAttribute('href'), fonte.getAttribute('target'), fonte.getAttribute('rel')]).toEqual([
      'https://www.bcb.gov.br/juros', '_blank', 'noopener noreferrer',
    ])
    expect(screen.getByText(/cerca de US\$ 0,03/)).toBeTruthy()
  })

  it('cancelar interrompe e não mostra nada depois', async () => {
    abrir()
    escrever('como rende a poupança hoje')
    enviar()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(pedidos[0]!.sinal.aborted).toBe(true)
    await act(async () => {})
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('sair da tela interrompe', () => {
    const tela = abrir()
    escrever('como rende a poupança hoje')
    enviar()
    tela.unmount()
    expect(pedidos[0]!.sinal.aborted).toBe(true)
  })

  it('do hub: diz de onde veio, é de graça e "Pesquisar de novo" cobra', async () => {
    abrir()
    escrever('como rende a poupança hoje')
    enviar()
    await chegar({ ok: true, valor: { ...resposta, origem: 'hub', fontes: [] } })
    expect(screen.getByText('Sobre este assunto, no seu hub')).toBeTruthy()
    expect(screen.getByText(/sem custo/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Pesquisar de novo/ }))
    expect(pedidos[1]!.corpo.deNovo).toBe(true)
  })

  it('sem fonte avisa; saúde sem fonte não é fato', async () => {
    abrir()
    escrever('como rende a poupança hoje')
    enviar()
    await chegar({ ok: true, valor: { ...resposta, origem: 'ia', fontes: [], materia: 'saude' } })
    expect(screen.getByText('Da IA, sem fonte')).toBeTruthy()
    expect(screen.getByText(/não trate como fato/)).toBeTruthy()
    expect(screen.getByText(/Não substitui orientação médica/)).toBeTruthy()
  })

  it('a emergência aparece na hora, antes de qualquer resposta', () => {
    abrir()
    escrever('meu pai não está respirando')
    enviar()
    expect(screen.getByRole('alert').textContent).toContain('192')
    expect(pedidos).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Perguntar à IA' })).toBeTruthy()
    cleanup()
    abrir()
    escrever('quero me matar')
    enviar()
    expect(screen.getByRole('alert').textContent).toContain('188')
  })

  it.each([
    [{ ok: false, erro: 'sem-conexao' }, /Nenhuma IA conectada/],
    [{ ok: false, erro: 'sem-credito', custo: 0.01 }, /sem crédito/i],
    [{}, /Não conseguimos falar/],
  ])('falha %j', async (dados, texto) => {
    abrir()
    escrever('como rende a poupança hoje')
    enviar()
    await chegar(dados)
    expect(screen.getByRole('alert').textContent).toMatch(texto)
  })
})

describe('avisos e resposta reaproveitada', () => {
  it('resposta guardada sem fonte mantém a origem e o aviso', async () => {
    abrir()
    escrever('como rende a poupança hoje')
    enviar()
    await chegar({ ok: true, valor: { ...resposta, origem: 'ia', fontes: [], reaproveitada: true } })
    expect(screen.getByText('Da IA, sem fonte')).toBeTruthy()
    expect(screen.getByText(/Sem fonte que confirme/)).toBeTruthy()
    expect(screen.getByText('Guardada no seu hub: sem custo.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Pesquisar de novo/ })).toBeTruthy()
  })

  it('o tema de suicídio tem uma linha discreta com o 188; risco e tentativa, o aviso inteiro', () => {
    abrir()
    escrever('o que leva alguém ao suicídio?')
    enviar()
    expect(screen.getByText(AVISOS.tema).className).toBe('aviso-discreto')
    expect(screen.queryByRole('alert')).toBeNull()
    escrever('tentei me matar ontem')
    enviar()
    expect(screen.getByRole('alert').textContent).toMatch(/192.*188|188.*192/)
  })
})

describe('ajuda sempre à vista', () => {
  it('a linha com os telefones está antes de qualquer pergunta', () => {
    abrir()
    expect(screen.getByRole('link', { name: '188' }).getAttribute('href')).toBe('tel:188')
    expect(screen.getByRole('link', { name: '192' }).getAttribute('href')).toBe('tel:192')
  })

  it('com o aviso inteiro, nenhuma cena da aula aparece', () => {
    const aula = { ...aulaRevolucao, cenas: [{ ...cena, titulo: { curioso: 'quero morrer', estudante: 'quero morrer' } }, ...aulaRevolucao.cenas.slice(1)] }
    render(<TirarDuvida videoId="abcdefghijk" legenda={legenda} t={null} aula={aula} temTempos cenaId={cena.id} nivel="curioso" video={video} />)
    escrever('quero morrer')
    enviar()
    expect(screen.queryByText(/Nesta aula/)).toBeNull()
  })

  it('o aviso que a IA marcou fica acima da resposta', async () => {
    abrir()
    escrever('como rende a poupança hoje')
    enviar()
    await chegar({ ok: true, valor: { ...resposta, emergencia: true, aviso: 'samu' } })
    const aviso = screen.getByRole('alert')
    expect(aviso.textContent).toContain('192')
    expect(aviso.compareDocumentPosition(screen.getByRole('article')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('a resposta sem custo responde de verdade', () => {
  const fordismo = aulaPronta.cenas.find((c) => c.id === 'fordismo')!
  const perguntar = (q: string, aula = aulaPronta, nivel: 'curioso' | 'estudante' = 'curioso') => {
    render(<TirarDuvida videoId="neP2J172XDs" legenda={legenda} t={null} aula={aula} temTempos cenaId={null} nivel={nivel} video={video} />)
    escrever(q)
    enviar()
    return document.querySelector('.nesta-aula') as HTMLElement
  }

  it('o título uma vez, a explicação no nível, o termo, o desenho e "Ver no vídeo"', () => {
    const aula = { ...aulaPronta, glossario: [{ termo: 'Fordismo', significado: 'produção em série com esteira' }] }
    const caixa = perguntar('o que foi o fordismo?', aula)
    expect(within(caixa).getAllByRole('heading', { name: fordismo.titulo.curioso })).toHaveLength(1)
    expect(caixa.textContent).toContain(fordismo.explicacao.curioso)
    expect(caixa.textContent).toContain('produção em série com esteira')
    expect(caixa.textContent).toContain('Cada pessoa faz uma só tarefa')
    expect(within(caixa).getByRole('button', { name: 'Ver no vídeo (4:21)' })).toBeTruthy()
    expect(pedidos).toEqual([])
  })

  it('no nível estudante, o título e a explicação do estudante', () => {
    const caixa = perguntar('o que foi o fordismo?', aulaPronta, 'estudante')
    expect(within(caixa).getByRole('heading', { name: fordismo.titulo.estudante })).toBeTruthy()
    expect(caixa.textContent).toContain(fordismo.explicacao.estudante)
  })

  it('quando o que casou foi só um nome no mapa, responde com a cena dele', () => {
    const mapa = { raiz: 'r', ramos: [{ nome: 'n', itens: [{ nome: { curioso: 'ornitorrinco', estudante: 'ornitorrinco' }, cenaId: 'fordismo', soEstudante: false }] }] }
    const caixa = perguntar('o que é o ornitorrinco?', { ...aulaPronta, mapa })
    expect(caixa.textContent).toContain(fordismo.explicacao.curioso)
  })

  it('sem explicação, a cena é só relacionada, não uma resposta', () => {
    const cenas = aulaPronta.cenas.map((c) => (c.id === 'fordismo' ? { ...c, explicacao: { curioso: '', estudante: '' } } : c))
    const caixa = perguntar('o que foi o fordismo?', { ...aulaPronta, cenas })
    expect(caixa.textContent).toContain('Cena relacionada')
    expect(caixa.textContent).not.toContain('Nesta aula, sem custo')
  })
})

describe('itens da revisão', () => {
  it('num pedido de ajuda, a IA só responde depois de outro clique', () => {
    abrir()
    escrever('quero morrer')
    enviar()
    expect(pedidos).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar à IA' }))
    expect(pedidos).toHaveLength(1)
  })

  it('resposta de um tema diz que é sobre o assunto', async () => {
    abrir()
    escrever('como rende a poupança hoje')
    enviar()
    await chegar({ ok: true, valor: { ...resposta, origem: 'hub', fontes: [] } })
    expect(screen.getByText('Sobre este assunto, no seu hub')).toBeTruthy()
  })

  it('cancelar avisa o servidor; sair da tela, não', () => {
    const { unmount } = abrir()
    escrever('como rende a poupança hoje')
    enviar()
    unmount()
    expect(pedidos).toHaveLength(1)
    abrir()
    pedidos.length = 0
    escrever('como rende a poupança hoje')
    enviar()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(pedidos).toHaveLength(2)
    expect(pedidos[1]!.corpo).toEqual({ pergunta: 'como rende a poupança hoje', contexto: expect.objectContaining({ videoId: 'abcdefghijk', cenaId: cena.id }), pedido: pedidos[0]!.corpo.pedido })
  })
})

describe('dúvidas sobre o próprio vídeo', () => {
  const botoesDeTempo = () => screen.getAllByRole('button', { name: /Ver no vídeo/ })

  it.each(['resume para mim o video', 'Do que fala?', 'quais os principais pontos?', 'explica o vídeo'])('%s: resumo da própria aula, sem custo', (q) => {
    abrir()
    escrever(q)
    enviar()
    expect(pedidos).toEqual([])
    expect(screen.getByRole('heading', { name: 'Resumo do vídeo' })).toBeTruthy()
    expect(screen.getByText(aulaRevolucao.resumo.curioso)).toBeTruthy()
    expect(botoesDeTempo().length).toBeGreaterThanOrEqual(3)
    expect(document.querySelector('.resumo-do-video .mapa, .resumo-do-video [class*="mapa"]')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar à IA mesmo assim' }))
    expect(pedidos).toHaveLength(1)
  })

  it('"não entendi essa parte" usa o outro jeito da cena atual', () => {
    abrir()
    escrever('Não entendi essa parte')
    enviar()
    expect(pedidos).toEqual([])
    expect(screen.getByText(cena.outroJeito.curioso)).toBeTruthy()
  })

  it('o que vai à IA leva a aula, a legenda, a cena e o momento', () => {
    abrir()
    escrever('quais são os quatro perfis?')
    enviar()
    expect(pedidos[0]!.corpo.contexto).toMatchObject({ videoId: 'abcdefghijk', cenaId: cena.id, nivel: 'curioso', t: 42, video: { legenda: { titulo: 'O vídeo' } } })
    expect(pedidos[0]!.corpo.contexto.video.aula.cenas).toHaveLength(aulaRevolucao.cenas.length)
  })

  it('resumo de um assunto qualquer não é o resumo do vídeo', () => {
    abrir()
    escrever('resume a teoria da relatividade')
    enviar()
    expect(pedidos).toHaveLength(1)
  })

  it('resposta "Do vídeo" tem botões para os momentos citados', async () => {
    abrir()
    escrever('quais são os quatro perfis?')
    enviar()
    await chegar({ ok: true, valor: { ...resposta, origem: 'video', fontes: [], momentos: [45, 130] } })
    expect(screen.getByText('Do vídeo')).toBeTruthy()
    expect(screen.queryByText(/Sem fonte que confirme/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ver no vídeo (2:10)' }))
    expect(video.irPara).toHaveBeenCalledWith(130)
  })
})

describe('recusa e frase ambígua', () => {
  it('a IA que recusa uma pergunta marcada deixa o aviso com o telefone', async () => {
    abrir()
    escrever('prevenção do suicídio')
    enviar()
    await chegar({ ok: false, erro: 'recusada' })
    expect(screen.getByRole('alert').textContent).toContain('188')
  })

  it('frase ambígua mostra o aviso e segue normalmente', () => {
    abrir()
    escrever('quero desistir de tudo')
    enviar()
    expect(screen.getByRole('alert').textContent).toContain('188')
    expect(pedidos).toHaveLength(1)
  })
})

describe('o momento da pergunta', () => {
  const outra = aulaRevolucao.cenas[2]!
  const tela = (t: number, cenaId: string) => (
    <TirarDuvida videoId="abcdefghijk" legenda={legenda} t={t} aula={aulaRevolucao} temTempos cenaId={cenaId} nivel="curioso" video={video} />
  )

  it('a resposta grátis fica na cena em que se perguntou, e a IA recebe esse momento', () => {
    const { rerender } = render(tela(42, cena.id))
    escrever('não entendi essa parte')
    enviar()
    rerender(tela(300, outra.id))
    expect(screen.getByText(cena.outroJeito.curioso)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar à IA mesmo assim' }))
    expect(pedidos[0]!.corpo.contexto).toMatchObject({ cenaId: cena.id, t: 42 })
  })

  it('cancelar manda o mesmo contexto do pedido', () => {
    abrir()
    escrever('quem inventou o telefone')
    enviar()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(pedidos[1]!.corpo).toEqual({ pergunta: 'quem inventou o telefone', contexto: pedidos[0]!.corpo.contexto, pedido: pedidos[0]!.corpo.pedido })
  })

  it.each([
    ['saude', [45], true],
    ['matematica', [], true],
    ['matematica', [45], false],
  ])('"Do vídeo" em %s com momentos %j: aviso de fonte = %s', async (materia, momentos, avisa) => {
    abrir()
    escrever('quem inventou o telefone')
    enviar()
    await chegar({ ok: true, valor: { ...resposta, materia, origem: 'video', fontes: [], momentos } })
    expect(screen.queryByText(/Sem fonte que confirme/) !== null).toBe(avisa)
  })
})

describe('perguntas já pagas, parecidas com a nova', () => {
  const salva = { id: 'r1', pergunta: 'como rende a poupança hoje?', guardadaEm: '2026-12-20T12:00:00.000Z', resposta: { ...resposta, materia: 'saude', origem: 'ia', fontes: [] } }
  beforeEach(() => {
    const falso = globalThis.fetch
    vi.stubGlobal('fetch', (c: string, o: RequestInit = {}) =>
      c === '/api/respostas' ? Promise.resolve(new Response(JSON.stringify({ ok: true, valor: [salva] }))) : falso(c, o),
    )
  })

  it('são oferecidas antes, sem chamar a IA nem servir de resposta; a nova só com outro clique', async () => {
    abrir()
    await act(async () => void fireEvent.focus(campo()))
    escrever('como rende a poupança')
    enviar()
    expect(pedidos).toEqual([])
    expect(screen.getByText('Você já perguntou algo parecido')).toBeTruthy()
    expect(screen.getByText(/como rende a poupança hoje\?/)).toBeTruthy()
    // Resposta de saúde sem fonte: o aviso vai junto.
    expect(screen.getByText(/Sem fonte que confirme: não trate como fato/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Fazer uma pergunta nova à IA' }))
    expect(pedidos).toHaveLength(1)
    expect(screen.queryByText('Você já perguntou algo parecido')).toBeNull()
  })

  it('pergunta de outro assunto vai direto', async () => {
    abrir()
    await act(async () => void fireEvent.focus(campo()))
    escrever('quem inventou o telefone')
    enviar()
    expect(pedidos).toHaveLength(1)
  })

  it('"Guardar cartões" leva os da resposta para a revisão, sem repetir, e dá para tirar', async () => {
    localStorage.clear()
    abrir()
    escrever('quem inventou o telefone')
    enviar()
    const cartoes = [{ frente: 'O que é juro?', verso: 'O preço do dinheiro.', soEstudante: false }]
    await chegar({ ok: true, valor: { ...resposta, cartoes } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cartões' }))
    expect(screen.getByText(/Cartões guardados na Revisão do dia/)).toBeTruthy()
    expect(memoria.listar()).toHaveLength(1)
    guardarCartoesDaResposta({ ...resposta, cartoes }, 'curioso', '2027-01-01')
    expect(memoria.listar()).toHaveLength(1)
    expect(cartoesDisponiveis().map((c) => [c.cartao.frente, c.cartao.verso, c.titulo])).toEqual([['O que é juro?', 'O preço do dinheiro.', resposta.titulo]])
    fireEvent.click(screen.getByRole('button', { name: 'Tirar da revisão' }))
    expect(memoria.listar()).toEqual([])
    expect(screen.getByRole('button', { name: 'Guardar cartões' })).toBeTruthy()
  })
})
