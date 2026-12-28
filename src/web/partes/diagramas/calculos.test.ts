import { describe, expect, it } from 'vitest'
import { amostrar, ecgPontos, formula, raizes, segmentar, nula, raizesCortadas, type DiagramaFuncao, rotulos } from './calculos'

const funcao = (mudancas: Partial<DiagramaFuncao> = {}): DiagramaFuncao => ({
  tipo: 'funcao',
  forma: 'quadratica',
  a: 1,
  b: -4,
  c: 3,
  xMin: -1,
  xMax: 5,
  marcarRaizes: true,
  ...mudancas,
})

describe('raizes', () => {
  it.each<[string, Partial<DiagramaFuncao>, number[]]>([
    ['x² − 4x + 3', {}, [1, 3]],
    ['x² + 1', { b: 0, c: 1 }, []],
    ['raiz dupla', { b: -2, c: 1 }, [1]],
    ['reta com a = 0', { forma: 'linear', a: 0, b: 2 }, []],
    ['reta 2x − 4', { forma: 'linear', a: 2, b: -4 }, [2]],
    ['quadrática sem x²', { a: 0, b: 2, c: -4 }, [2]],
    ['exponencial deslocada', { forma: 'exponencial', a: 1, b: 1, c: -1 }, [0]],
    ['exponencial sem raiz', { forma: 'exponencial', a: 1, b: 1, c: 1 }, []],
    ['seno sem raiz', { forma: 'seno', a: 1, b: 1, c: 2 }, []],
  ])('%s', (_caso, mudancas, esperado) => {
    expect(raizes(funcao(mudancas))).toEqual(esperado)
  })

  it('do seno, só as do trecho desenhado', () => {
    const achadas = raizes(funcao({ forma: 'seno', a: 1, b: 1, c: 0, xMin: -0.5, xMax: 7 }))
    expect(achadas.map((x) => x.toFixed(2))).toEqual(['0.00', '3.14', '6.28'])
  })
})

describe('nula', () => {
  it.each<[string, Partial<DiagramaFuncao>, boolean]>([
    ['sen(πx) em -10..10, que só é zero nas amostras', { forma: 'seno', a: 1, b: Math.PI, c: 0, xMin: -10, xMax: 10 }, false],
    ['seno sem amplitude', { forma: 'seno', a: 0, b: 1, c: 0 }, true],
    ['seno sem frequência', { forma: 'seno', a: 2, b: 0, c: 0 }, true],
    ['reta nula', { forma: 'linear', a: 0, b: 0 }, true],
    ['reta y = x', { forma: 'linear', a: 1, b: 0 }, false],
    ['quadrática nula', { a: 0, b: 0, c: 0 }, true],
    ['exponencial que se cancela', { forma: 'exponencial', a: 1, b: 0, c: -1 }, true],
    ['exponencial sem coeficientes', { forma: 'exponencial', a: 0, b: 3, c: 0 }, true],
    ['exponencial comum', { forma: 'exponencial', a: 1, b: 1, c: -1 }, false],
  ])('%s', (_caso, mudancas, esperado) => {
    expect(nula(funcao(mudancas))).toBe(esperado)
  })
})

describe('raizesCortadas', () => {
  const seno = (periodos: number, mudancas: Partial<DiagramaFuncao> = {}) =>
    funcao({ forma: 'seno', a: 1, b: 1, c: 0, xMin: 0, xMax: periodos * 2 * Math.PI, ...mudancas })

  it('com 12 períodos exatos há 13 raízes por família, e uma fica de fora', () => {
    expect(raizesCortadas(seno(12))).toBe(true)
  })

  it('não diz que cortou quando todas couberam', () => {
    expect(raizesCortadas(seno(11))).toBe(false)
    expect(raizesCortadas(seno(12, { xMin: 0.1, xMax: 12 * 2 * Math.PI - 0.1 }))).toBe(false)
  })
})

describe('formula', () => {
  it('escreve como no caderno', () => {
    expect(formula(funcao())).toBe('y = x² − 4x + 3')
    expect(formula(funcao({ forma: 'linear', a: -1, b: 0 }))).toBe('y = −x')
    expect(formula(funcao({ forma: 'seno', a: 2, b: 0.5, c: -1 }))).toBe('y = 2·sen(0,5x) − 1')
    expect(formula(funcao({ forma: 'exponencial', a: 1, b: 2, c: 0 }))).toBe('y = e^(2x)')
  })
})

describe('amostrar', () => {
  const finito = (d: DiagramaFuncao) => {
    const { pontos, yMin, yMax } = amostrar(d)
    expect([yMin, yMax].every(Number.isFinite)).toBe(true)
    expect(yMin).toBeLessThan(yMax)
    for (const p of pontos) if (p) expect(p.every(Number.isFinite)).toBe(true)
    return { pontos, yMin, yMax }
  }

  it('enquadra a parábola inteira e o eixo x', () => {
    const { yMin, yMax } = finito(funcao())
    expect(yMin).toBeLessThan(-1)
    expect(yMax).toBeGreaterThanOrEqual(8)
    expect(yMax).toBeLessThan(12)
  })

  it('abre uma falha onde o valor é infinito', () => {
    const { pontos } = finito(funcao({ forma: 'exponencial', a: 1, b: 500, c: 0, xMin: 0, xMax: 10 }))
    expect(pontos).toContain(null)
  })

  it('não deixa um valor enorme achatar o resto', () => {
    const { yMax } = finito(funcao({ forma: 'exponencial', a: 1, b: 3, c: 0, xMin: 0, xMax: 10 }))
    expect(yMax).toBeLessThan(Math.exp(30) / 2)
  })

  it('aguenta uma constante e um trecho sem nenhum valor finito', () => {
    finito(funcao({ forma: 'linear', a: 0, b: 0 }))
    expect(finito(funcao({ xMin: -1e308, xMax: 1e308 })).pontos.every((p) => p === null)).toBe(true)
  })
})

describe('ecgPontos', () => {
  const ys = (ritmo: Parameters<typeof ecgPontos>[0]) => ecgPontos(ritmo).map(([, y]) => y)
  const altura = (ritmo: Parameters<typeof ecgPontos>[0]) => Math.max(...ys(ritmo)) - Math.min(...ys(ritmo))
  const repete = (ritmo: Parameters<typeof ecgPontos>[0], periodo: number) => {
    const y = ys(ritmo)
    return y.slice(periodo).every((v, i) => Math.abs(v - y[i]!) < 0.01)
  }

  it('é sempre igual e emenda sem salto ao dar a volta', () => {
    for (const ritmo of ['normal', 'fibrilacao-ventricular', 'taquicardia-ventricular', 'assistolia'] as const) {
      expect(ecgPontos(ritmo)).toEqual(ecgPontos(ritmo))
      expect(ecgPontos(ritmo).at(-1)![0]).toBe(720)
      expect(repete(ritmo, 360)).toBe(true)
    }
  })

  it('distingue os quatro ritmos', () => {
    expect(repete('normal', 60)).toBe(true)
    expect(repete('taquicardia-ventricular', 30)).toBe(true)
    expect(repete('fibrilacao-ventricular', 60)).toBe(false)
    expect(repete('fibrilacao-ventricular', 30)).toBe(false)
    expect(altura('normal')).toBeGreaterThan(30)
    expect(altura('taquicardia-ventricular')).toBeGreaterThan(30)
    expect(altura('assistolia')).toBeLessThan(5)
  })
})

describe('segmentar', () => {
  it('separa o texto nas partes comentadas, com o número da nota', () => {
    expect(segmentar('Ser ou não ser', ['não ser', 'Ser'])).toEqual([
      { texto: 'Ser', nota: 1 },
      { texto: ' ou ', nota: null },
      { texto: 'não ser', nota: 0 },
    ])
  })

  it('não sobrepõe partes: a que cruza com outra fica sem marca', () => {
    expect(segmentar('abcd', ['bc', 'cd', 'z'])).toEqual([
      { texto: 'a', nota: null },
      { texto: 'bc', nota: 0 },
      { texto: 'd', nota: null },
    ])
  })
})

describe('rótulos das raízes', () => {
  const caixa = (r: { x: number; ancora: 'start' | 'end' }, texto: string) => {
    const largura = texto.length * 8
    return r.ancora === 'start' ? [r.x, r.x + largura] : [r.x - largura, r.x]
  }

  it.each([[[10, 14]], [[2]], [[357]], [[346, 352]], [[100, 250]]])('ficam dentro do gráfico e não se sobrepõem (%o)', (posicoes) => {
    const textos = posicoes.map(() => 'x = 2,25')
    const lugares = rotulos(posicoes, textos, 360)
    lugares.forEach((r, i) => {
      const [de, ate] = caixa(r, textos[i]!)
      expect(de).toBeGreaterThanOrEqual(0)
      expect(ate).toBeLessThanOrEqual(360)
    })
    if (lugares.length === 2 && lugares[0]!.linha === lugares[1]!.linha) {
      const [a, b] = lugares.map((r, i) => caixa(r, textos[i]!))
      expect(a![1]! <= b![0]! || b![1]! <= a![0]!).toBe(true)
    }
  })
})
