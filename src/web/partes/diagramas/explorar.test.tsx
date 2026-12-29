// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aulaParabola, aulaRevolucao } from '../../../shared/exemplos'
import type { Aula, Diagrama } from '../../../shared/tipos'
import { Paineis } from '../Paineis'
import { usePaineis } from '../usePaineis'
import { controlesDaFuncao, mudancas, raizes, type DiagramaFuncao } from './calculos'
import { DiagramaView } from './DiagramaView'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const pronto = { tocando: false, pular: true }
const animando = { tocando: true, pular: false }
const abrir = (diagrama: Diagrama, aoExplorar = vi.fn(), movimento = pronto) => ({
  aoExplorar,
  ...render(<DiagramaView diagrama={diagrama} movimento={movimento} aoExplorar={aoExplorar} />),
})
const peca = (nome: string | RegExp) => screen.getByRole('button', { name: nome })
const situacao = (nome: string | RegExp) => peca(nome).closest('[data-peca]')!.getAttribute('data-peca')
const nota = () => screen.getByRole('status').textContent

const CICLO: Diagrama = { tipo: 'ciclo', etapas: ['evapora', 'condensa', 'chove', 'corre'].map((nome) => ({ nome, descricao: `d-${nome}` })) }
const FUNCAO: DiagramaFuncao = { tipo: 'funcao', forma: 'quadratica', a: 1, b: -4, c: 3, xMin: -1, xMax: 5, marcarRaizes: true }

describe('explorar as peças', () => {
  const passar = (ms: number) => {
    for (let i = 0; i < ms; i += 50) act(() => void vi.advanceTimersByTime(50))
  }
  const esperando = (raiz: HTMLElement) => raiz.querySelectorAll('.parte.espera').length

  it('com o vídeo pausado no meio da construção, tocar completa o desenho e já explora a peça', () => {
    vi.useFakeTimers()
    const aoExplorar = vi.fn()
    const desenho = (tocando: boolean) => <DiagramaView diagrama={CICLO} movimento={{ tocando, pular: false, atraso: 500 }} aoExplorar={aoExplorar} />
    const { container, rerender } = render(desenho(true))
    passar(1200)
    rerender(desenho(false))
    passar(5000)
    expect(esperando(container)).toBeGreaterThan(0)
    expect(nota()).toContain('Toque em uma etapa')
    fireEvent.click(peca(/corre/))
    expect(esperando(container)).toBe(0)
    expect(situacao(/corre/)).toBe('frente')
    expect(aoExplorar).toHaveBeenCalledOnce()
    // Voltar a tocar não refaz nem solta.
    rerender(desenho(true))
    passar(4000)
    expect(situacao(/corre/)).toBe('frente')
  })

  it('também com o vídeo tocando, e durante um "Ver de novo" depois de um pulo; o desenho seguinte se constrói normal', () => {
    vi.useFakeTimers()
    const { container, rerender } = abrir(CICLO, vi.fn(), animando)
    fireEvent.click(peca(/evapora/))
    expect(esperando(container)).toBe(0)
    rerender(<DiagramaView diagrama={{ tipo: 'passos', itens: ['um', 'dois'] }} movimento={animando} />)
    expect(esperando(container)).toBe(2)
    rerender(<DiagramaView diagrama={CICLO} movimento={pronto} />)
    fireEvent.click(peca('Ver de novo'))
    expect(esperando(container)).toBeGreaterThan(0)
    fireEvent.click(peca(/chove/))
    expect(esperando(container)).toBe(0)
    expect(situacao(/chove/)).toBe('frente')
    fireEvent.click(peca('Ver de novo'))
    expect(esperando(container)).toBeGreaterThan(0)
  })

  it('ciclo: a peça vem para a frente, as vizinhas acendem, a outra recua e a ligação vai em palavras', async () => {
    const usuario = userEvent.setup()
    abrir(CICLO)
    await usuario.click(peca(/evapora/))
    expect(situacao(/evapora/)).toBe('frente')
    expect(situacao(/condensa/)).toBe('ligada')
    expect(situacao(/corre/)).toBe('ligada')
    expect(situacao(/chove/)).toBe('recuada')
    expect(nota()).toContain('corre')
    expect(nota()).toContain('condensa')
    await usuario.click(peca(/evapora/))
    expect(situacao(/chove/)).toBe('')
  })

  it('com o teclado: Enter escolhe e Esc solta', async () => {
    const usuario = userEvent.setup()
    abrir(CICLO)
    act(() => peca(/chove/).focus())
    await usuario.keyboard('{Enter}')
    expect(situacao(/chove/)).toBe('frente')
    await usuario.keyboard('{Escape}')
    expect(situacao(/chove/)).toBe('')
  })

  it('causas: uma causa acende o fato, não as consequências; o fato acende tudo', async () => {
    const usuario = userEvent.setup()
    abrir({ tipo: 'causas', causas: ['frio', 'fome'], fato: 'êxodo', consequencias: ['cidades'] })
    await usuario.click(peca('frio'))
    expect([situacao('êxodo'), situacao('fome'), situacao('cidades')]).toEqual(['ligada', 'recuada', 'recuada'])
    await usuario.click(peca('êxodo'))
    expect([situacao('frio'), situacao('fome'), situacao('cidades')]).toEqual(['ligada', 'ligada', 'ligada'])
  })

  it.each<[Diagrama, RegExp]>([
    [{ tipo: 'partes', todo: 'o todo', partes: [{ nome: 'asa', descricao: 'voa' }, { nome: 'bico', descricao: 'come' }] }, /asa/],
    [{ tipo: 'linha-do-tempo', eventos: [{ quando: '1500', oque: 'chegada' }, { quando: '1822', oque: 'grito' }] }, /1500/],
    [{ tipo: 'classificacao', raiz: 'seres', grupos: [{ nome: 'aves', exemplos: ['pato'] }, { nome: 'peixes', exemplos: ['pacu'] }] }, /aves/],
    [{ tipo: 'passos', itens: ['bater', 'assar'] }, /bater/],
    [{ tipo: 'comparacao', esquerda: { titulo: 'A', pontos: ['liso'] }, direita: { titulo: 'B', pontos: ['áspero'] } }, /liso/],
    [{ tipo: 'trecho', texto: 'Ser ou não ser', notas: [{ parte: 'Ser', comentario: 'verbo' }, { parte: 'não', comentario: 'nega' }] }, /verbo/],
  ])('$tipo: tocar fixa e destaca', async (diagrama, nome) => {
    const { aoExplorar } = abrir(diagrama)
    await userEvent.setup().click(peca(nome))
    expect(aoExplorar).toHaveBeenCalled()
    expect(situacao(nome)).toBe('frente')
  })

  it('trecho: tocar na nota acende o pedaço do texto, e tocar no pedaço acende a nota', async () => {
    const usuario = userEvent.setup()
    const { container } = abrir({ tipo: 'trecho', texto: 'Ser ou não ser', notas: [{ parte: 'Ser', comentario: 'verbo' }, { parte: 'não', comentario: 'nega' }] })
    const [ser, nao] = container.querySelectorAll('mark')
    await usuario.click(peca(/verbo/))
    expect(ser!.className).toContain('aceso')
    await usuario.click(nao!)
    expect(situacao(/nega/)).toBe('frente')
    expect(ser!.className).not.toContain('aceso')
  })

  it('conta: destaca só o que mudou da linha anterior', async () => {
    const { container } = abrir({ tipo: 'conta', linhas: ['f(3) = 3² − 18 + 5', 'f(3) = 9 − 18 + 5'], resultado: '−4' })
    await userEvent.setup().click(peca('f(3) = 9 − 18 + 5'))
    expect([...container.querySelectorAll('.mudou')].map((m) => m.textContent)).toEqual(['9'])
  })

  it('trocar de desenho ou pedir "Ver de novo" solta a peça', async () => {
    const usuario = userEvent.setup()
    const { rerender } = abrir(CICLO)
    await usuario.click(peca(/evapora/))
    await usuario.click(peca('Ver de novo'))
    expect(situacao(/evapora/)).toBe('')
    rerender(<DiagramaView diagrama={{ tipo: 'passos', itens: ['um', 'dois'] }} movimento={pronto} />)
    expect(situacao('um')).toBe('')
  })
})

describe('explorar a função', () => {
  it('o ponto anda e diz x e y; perto da raiz, encaixa nela', () => {
    const { aoExplorar } = abrir(FUNCAO)
    const ponto = screen.getByRole('slider', { name: 'Ponto na curva' })
    fireEvent.change(ponto, { target: { value: '4' } })
    expect(ponto.getAttribute('aria-valuetext')).toBe('x = 4, y = 3')
    expect(aoExplorar).toHaveBeenCalled()
    fireEvent.change(ponto, { target: { value: '3' } })
    expect(ponto.getAttribute('aria-valuetext')).toBe('x = 3, y = 0, raiz')
  })

  it('a, b e c deformam na hora e "Voltar ao original" desfaz', async () => {
    const { container } = abrir(FUNCAO)
    const curva = () => container.querySelector('path.tracado')!.getAttribute('d')
    const antes = curva()
    expect(peca('Voltar ao original')).toHaveProperty('disabled', true)
    fireEvent.change(screen.getByRole('slider', { name: 'a' }), { target: { value: '2' } })
    expect(screen.getByText('y = 2x² − 4x + 3')).toBeTruthy()
    expect(screen.getByText('Não cruza o eixo x.')).toBeTruthy()
    expect(curva()).not.toBe(antes)
    await userEvent.setup().click(peca('Voltar ao original'))
    expect(screen.getByText('y = x² − 4x + 3')).toBeTruthy()
    expect(curva()).toBe(antes)
  })

  it('mexer durante a construção completa o gráfico na hora, mesmo pausado', () => {
    const { container, aoExplorar } = abrir(FUNCAO, vi.fn(), { tocando: false, pular: false })
    expect(container.querySelector('.parte.espera')).toBeTruthy()
    fireEvent.change(screen.getByRole('slider', { name: 'a' }), { target: { value: '2' } })
    expect(container.querySelector('.parte.espera')).toBeNull()
    expect(screen.getByText('y = 2x² − 4x + 3')).toBeTruthy()
    expect(aoExplorar).toHaveBeenCalledOnce()
  })

  it('os controles alcançam o valor original e o zero, e só os números que a forma usa', () => {
    const controles = controlesDaFuncao(FUNCAO)
    expect(controles.map((c) => c.letra)).toEqual(['a', 'b', 'c'])
    for (const { letra, limite, passo } of controles) {
      expect(limite).toBeGreaterThanOrEqual(Math.abs(FUNCAO[letra]))
      expect(Math.abs(limite / passo - Math.round(limite / passo))).toBeLessThan(1e-6)
    }
    expect(controlesDaFuncao({ ...FUNCAO, forma: 'linear' }).map((c) => c.letra)).toEqual(['a', 'b'])
    for (const forma of ['linear', 'quadratica', 'seno', 'exponencial'] as const)
      for (const c of controlesDaFuncao({ ...FUNCAO, forma, a: 0, b: 0, c: 0 })) expect(c.limite).toBeGreaterThan(0)
  })
})

describe('números da função', () => {
  it('a curva que só encosta no eixo tem uma raiz, em toda posição dos controles', () => {
    let toques = 0
    for (const base of [FUNCAO, { ...FUNCAO, a: 0.5, b: 1, c: 0 }, { ...FUNCAO, a: 0.1, b: 0.2, c: 0.1, xMin: -3, xMax: 3 }, { ...FUNCAO, a: -1, b: 0, c: 4, xMin: -3, xMax: 3 }]) {
      const [as, bs, cs] = controlesDaFuncao(base).map(({ limite, passo }) =>
        Array.from({ length: Math.round((2 * limite) / passo) + 1 }, (_, i) => Number((i * passo - limite).toPrecision(12)) || 0),
      )
      const inteiro = (n: number) => BigInt(Math.round(n * 1e6))
      for (const a of as!)
        for (const b of bs!)
          for (const c of cs!) {
            if (!a || inteiro(b) ** 2n !== 4n * inteiro(a) * inteiro(c)) continue
            toques++
            const achadas = raizes({ ...base, a, b, c })
            if (achadas.length !== 1) expect({ a, b, c, achadas }).toBe('uma raiz')
          }
    }
    expect(toques).toBeGreaterThan(50)
  })

  it('encostar não vira "Não cruza", e quase encostar continua sem raiz', () => {
    abrir({ ...FUNCAO, a: -1.8, b: -4.8, c: -3.2, xMin: -5, xMax: 5 })
    expect(screen.getByText('Raiz: x = −1,33')).toBeTruthy()
    expect(raizes({ ...FUNCAO, a: 1, b: 2, c: 1.001 })).toEqual([])
  })

  it('com passo pequeno, a fórmula e os controles mostram o número que a curva usa', () => {
    abrir({ ...FUNCAO, forma: 'exponencial', a: 100, b: 0.05, c: 0, xMin: 0, xMax: 30 })
    expect(screen.getByText('y = 100·e^(0,05x)')).toBeTruthy()
    const b = screen.getByRole('slider', { name: 'b' })
    fireEvent.change(b, { target: { value: '0.046' } })
    expect(screen.getByText('y = 100·e^(0,046x)')).toBeTruthy()
    expect(b.getAttribute('aria-valuetext')).toBe('0,046')
    expect(b.closest('label')!.textContent).toContain('0,046')
  })

  it('um número pequeno da aula não aparece como zero', () => {
    abrir({ ...FUNCAO, a: 0.004, b: 0, c: 0, xMin: -100, xMax: 100 })
    expect(screen.getByText('y = 0,004x²')).toBeTruthy()
  })

  it('trecho escrito ao contrário desenha o mesmo pedaço, sem parecer mexido', () => {
    const { rerender, container } = abrir({ ...FUNCAO, xMin: 5, xMax: -1 })
    rerender(<DiagramaView diagrama={{ ...FUNCAO, xMin: 5, xMax: -1 }} movimento={pronto} />)
    expect(peca('Voltar ao original')).toHaveProperty('disabled', true)
    expect(container.querySelector('.fantasma')).toBeNull()
    expect(screen.getByText('Raízes: x = 1 e x = 3')).toBeTruthy()
  })

  it('sem trecho para desenhar, avisa em vez de quebrar', () => {
    const { container } = abrir({ ...FUNCAO, xMin: 2, xMax: 2 })
    expect(screen.getByText('Não dá para desenhar este gráfico.')).toBeTruthy()
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
  })
})

describe('o dedo no gráfico', () => {
  const enviar = (alvo: Element, tipo: string, x: number, y: number, { dedo = 1, pointerType = 'touch' } = {}) => {
    const e = new MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
    for (const [nome, value] of Object.entries({ pointerId: dedo, isPrimary: dedo === 1, pointerType })) Object.defineProperty(e, nome, { value })
    fireEvent(alvo, e)
  }
  const montar = () => {
    const tela = abrir({ ...FUNCAO, xMin: 0, xMax: 10 })
    const grafico = tela.container.querySelector('svg.grafico')!
    vi.spyOn(grafico, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 360, 200))
    return { ...tela, grafico, x: () => Number((screen.getByRole('slider', { name: 'Ponto na curva' }) as HTMLInputElement).value) }
  }

  it('rolar a página a partir do gráfico não fixa nem mexe no ponto', () => {
    const { aoExplorar, grafico, x } = montar()
    enviar(grafico, 'pointerdown', 100, 100)
    enviar(grafico, 'pointermove', 102, 110)
    enviar(grafico, 'pointercancel', 102, 110)
    expect(aoExplorar).not.toHaveBeenCalled()
    expect(x()).toBe(8)
  })

  it('tocar, ou andar de lado, explora', () => {
    const { aoExplorar, grafico, x } = montar()
    enviar(grafico, 'pointerdown', 180, 100)
    expect(aoExplorar).not.toHaveBeenCalled()
    enviar(grafico, 'pointerup', 180, 100)
    expect(aoExplorar).toHaveBeenCalledOnce()
    expect(x()).toBe(5)
    enviar(grafico, 'pointerdown', 180, 100)
    enviar(grafico, 'pointermove', 214, 102)
    expect(x()).toBe(6)
  })

  it('um segundo dedo não leva nem solta o ponto; perder o ponteiro solta', () => {
    const { grafico, x } = montar()
    enviar(grafico, 'pointerdown', 180, 100, { pointerType: 'mouse' })
    enviar(grafico, 'pointermove', 316, 100, { dedo: 2 })
    enviar(grafico, 'pointerup', 316, 100, { dedo: 2 })
    expect(x()).toBe(5)
    expect(grafico.getAttribute('class')).toContain('pegando')
    enviar(grafico, 'lostpointercapture', 180, 100, { pointerType: 'mouse' })
    expect(grafico.getAttribute('class')).not.toContain('pegando')
  })
})

describe('as frases', () => {
  it('na linha do tempo, um fato vem antes do outro, não "leva a" ele', () => {
    abrir({ tipo: 'linha-do-tempo', eventos: ['1500', '1822', '1889'].map((quando) => ({ quando, oque: `fato de ${quando}` })) })
    fireEvent.click(peca(/^1822/))
    expect(nota()).toBe('Vem depois de “1500” e antes de “1889”')
    fireEvent.click(peca(/^1500/))
    expect(nota()).toBe('É o começo e vem antes de “1822”')
    fireEvent.click(peca(/^1889/))
    expect(nota()).toBe('Vem depois de “1822” e é o fim')
  })

  it('na conta, só fala do grifo quando há um', () => {
    const { container } = abrir({ tipo: 'conta', linhas: ['x = 2 + 2', 'x = 4'], resultado: '4' })
    fireEvent.click(peca('x = 4'))
    expect(nota()).toContain('O grifo mostra')
    fireEvent.click(peca('4'))
    expect(container.querySelector('.mudou')).toBeNull()
    expect(nota()).not.toContain('grifo')
  })
})

describe('mudancas', () => {
  it('separa o novo do que continua, sem perder texto', () => {
    const pedacos = mudancas('Δ = (−6)² − 4 · 1 · 5', 'Δ = 36 − 20 = 16')
    expect(pedacos.map((p) => p.texto).join('')).toBe('Δ = 36 − 20 = 16')
    expect(pedacos.filter((p) => p.novo).map((p) => p.texto.trim()).join(' ')).toContain('36')
    expect(mudancas('a + b', 'a + b')).toEqual([{ texto: 'a + b', novo: false }])
  })
})

function NosPaineis({ aula, t }: { aula: Aula; t: number }) {
  const paineis = usePaineis(aula, t, 'estudante', false)
  return <Paineis paineis={paineis} aula={aula} nivel="estudante" t={t} />
}

describe('nos painéis', () => {
  it('explorar fixa a cena, como "Não entendi"', async () => {
    const usuario = userEvent.setup()
    const cena = aulaRevolucao.cenas.find((c) => c.diagrama.estudante?.tipo === 'causas')!
    render(<NosPaineis aula={aulaRevolucao} t={cena.inicio! + 1} />)
    await usuario.click(peca('Ver de novo'))
    expect(peca('Fixar')).toBeTruthy()
    cleanup()
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    render(<NosPaineis aula={aulaRevolucao} t={cena.inicio! + 1} />)
    const d = cena.diagrama.estudante as Extract<Diagrama, { tipo: 'causas' }>
    await usuario.click(within(screen.getByRole('figure')).getByRole('button', { name: d.fato }))
    expect(peca('Soltar')).toBeTruthy()
  })

  it('mexer na curva também fixa', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    const cena = aulaParabola.cenas.find((c) => c.diagrama.estudante?.tipo === 'funcao')!
    render(<NosPaineis aula={aulaParabola} t={cena.inicio! + 1} />)
    fireEvent.change(screen.getByRole('slider', { name: 'a' }), { target: { value: '0' } })
    expect(peca('Soltar')).toBeTruthy()
  })
})
