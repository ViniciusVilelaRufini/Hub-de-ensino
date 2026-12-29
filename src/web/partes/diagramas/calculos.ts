// As contas dos diagramas, sem nada de tela.
import type { Diagrama } from '../../../shared/tipos'

export type DiagramaFuncao = Extract<Diagrama, { tipo: 'funcao' }>
export type Ritmo = Extract<Diagrama, { tipo: 'ecg' }>['tracados'][number]['ritmo']
export type Ponto = [x: number, y: number]

export function valor({ forma, a, b, c }: DiagramaFuncao, x: number): number {
  switch (forma) {
    case 'linear':
      return a * x + b
    case 'quadratica':
      return a * x * x + b * x + c
    case 'seno':
      return a * Math.sin(b * x) + c
    case 'exponencial':
      return a * Math.exp(b * x) + c
  }
}

const reta = (a: number, b: number) => (a === 0 ? [] : [-b / a])

function todasAsRaizes(d: DiagramaFuncao): number[] {
  const { forma, a, b, c } = d
  if (forma === 'linear') return reta(a, b)
  if (forma === 'quadratica') {
    if (a === 0) return reta(b, c)
    // Quando a curva só encosta no eixo, a conta em binário pode dar um pouco abaixo de zero.
    const [b2, q] = [b * b, 4 * a * c]
    const delta = Math.abs(b2 - q) <= 1e-9 * Math.max(b2, Math.abs(q)) ? 0 : b2 - q
    if (delta < 0) return []
    return [(-b - Math.sqrt(delta)) / (2 * a), (-b + Math.sqrt(delta)) / (2 * a)]
  }
  if (a === 0 || b === 0) return []
  if (forma === 'exponencial') return -c / a > 0 ? [Math.log(-c / a) / b] : []
  // Seno tem infinitas raízes: só as do trecho desenhado, e nunca uma lista sem fim.
  return familiasDoSeno(d).flatMap(({ primeira, volta, quantas }) =>
    Array.from({ length: Math.max(0, Math.min(MAXIMO_DO_SENO, quantas) || 0) }, (_, k) => primeira + k * volta),
  )
}

const MAXIMO_DO_SENO = 12

/** As raízes do seno vêm em duas famílias, uma por volta cada: a primeira no trecho e quantas há nele. */
function familiasDoSeno({ a, b, c, xMin, xMax }: DiagramaFuncao) {
  if (a === 0 || b === 0 || Math.abs(c / a) > 1) return []
  const base = Math.asin(-c / a)
  const volta = (2 * Math.PI) / Math.abs(b)
  return [base / b, (Math.PI - base) / b].map((r) => {
    const primeira = r + Math.ceil((xMin - r) / volta - 1e-9) * volta
    return { primeira, volta, quantas: Math.floor((xMax - primeira) / volta + 1e-9) + 1 }
  })
}

/** A função é zero em todo o trecho: listar raízes não faz sentido. */
export function nula({ forma, a, b, c }: DiagramaFuncao): boolean {
  switch (forma) {
    case 'linear':
      return a === 0 && b === 0
    case 'quadratica':
      return a === 0 && b === 0 && c === 0
    case 'seno':
      return c === 0 && (a === 0 || b === 0)
    case 'exponencial':
      return (a === 0 && c === 0) || (b === 0 && a + c === 0)
  }
}

/** O seno tem mais raízes no trecho do que `raizes` lista. */
export const raizesCortadas = (d: DiagramaFuncao) =>
  d.forma === 'seno' && familiasDoSeno(d).some((f) => f.quantas > MAXIMO_DO_SENO)

export type Rotulo = { x: number; ancora: 'start' | 'end'; linha: number }

/**
 * Onde escrever o rótulo de cada raiz (posições em px, em ordem): do lado de fora,
 * virado para dentro se sair do gráfico, e uma linha além se cair sobre o anterior.
 */
export function rotulos(posicoes: number[], textos: string[], largura: number): Rotulo[] {
  const ocupados: [number, number, number][] = []
  return posicoes.map((px, i) => {
    const tamanho = textos[i]!.length * 8
    let ancora: Rotulo['ancora'] = i === 0 ? 'end' : 'start'
    if (ancora === 'end' && px - 7 - tamanho < 0) ancora = 'start'
    else if (ancora === 'start' && px + 7 + tamanho > largura) ancora = 'end'
    const x = ancora === 'end' ? px - 7 : px + 7
    const [de, ate] = ancora === 'end' ? [x - tamanho, x] : [x, x + tamanho]
    let linha = 0
    while (ocupados.some(([d, a, l]) => l === linha && de < a && d < ate)) linha++
    ocupados.push([de, ate, linha])
    return { x, ancora, linha }
  })
}

/** Raízes reais em ordem, sem repetição. */
export function raizes(d: DiagramaFuncao): number[] {
  const arredondadas = todasAsRaizes(d)
    .filter(Number.isFinite)
    .map((x) => Math.round(x * 1e6) / 1e6 || 0)
  return [...new Set(arredondadas)].sort((a, b) => a - b)
}

export function numero(n: number, casas = 2): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: casas }).replace(/^-(?=0$)/, '').replace('-', '−')
}

/** Quantas casas mostram um passo por inteiro: 0,002 pede três. */
export const casasDoPasso = (passo: number) => (passo > 0 && Number.isFinite(passo) ? Math.min(12, Math.max(2, Math.ceil(-Math.log10(passo) - 1e-9))) : 2)

export type Casas = Record<'a' | 'b' | 'c', number>
/** As casas de cada número da fórmula: as do passo do controle, ou mais se o da aula for menor ainda. */
export function casasDaFormula(d: DiagramaFuncao): Casas {
  const casas: Casas = { a: 2, b: 2, c: 2 }
  for (const { letra, passo } of controlesDaFuncao(d)) {
    const n = Math.abs(d[letra])
    casas[letra] = Math.max(casasDoPasso(passo), n > 0 && n < 0.1 ? casasDoPasso(n / 100) : 2)
  }
  return casas
}

export function formula({ forma, a, b, c }: DiagramaFuncao, casas: Casas = { a: 2, b: 2, c: 2 }): string {
  const vezes = (k: number, resto: string, quantas = casas.a) =>
    k === 0 ? '' : `${k === 1 ? '' : k === -1 ? '−' : numero(k, quantas)}${resto}`
  const x = (k: number) => `${k === 1 ? '' : k === -1 ? '−' : numero(k, casas.b)}x`
  const termos = {
    linear: [vezes(a, 'x'), b ? numero(b, casas.b) : ''],
    quadratica: [vezes(a, 'x²'), vezes(b, 'x', casas.b), c ? numero(c, casas.c) : ''],
    seno: [vezes(a, a === 1 || a === -1 ? `sen(${x(b)})` : `·sen(${x(b)})`), c ? numero(c, casas.c) : ''],
    exponencial: [vezes(a, a === 1 || a === -1 ? `e^(${x(b)})` : `·e^(${x(b)})`), c ? numero(c, casas.c) : ''],
  }[forma]
  const soma = termos
    .filter(Boolean)
    .reduce((s, t) => (s === '' ? t : t.startsWith('−') ? `${s} − ${t.slice(1)}` : `${s} + ${t}`), '')
  return `y = ${soma || '0'}`
}

/** Pontos da curva (nulo = falha no traço) e a faixa de y que vale a pena mostrar. */
export function amostrar(d: DiagramaFuncao, quantos = 200): { pontos: (Ponto | null)[]; yMin: number; yMax: number } {
  const pontos = Array.from({ length: quantos + 1 }, (_, i): Ponto | null => {
    const x = d.xMin + ((d.xMax - d.xMin) * i) / quantos
    const y = valor(d, x)
    return Number.isFinite(x) && Number.isFinite(y) && Math.abs(y) <= 1e12 ? [x, y] : null
  })
  const ys = pontos.flatMap((p) => (p ? [p[1]] : [])).sort((a, b) => a - b)
  const parte = (q: number) => ys[Math.round((ys.length - 1) * q)] ?? 0
  // Um pico muito acima do resto fica de fora em vez de achatar a curva.
  const folga = 2 * (parte(0.9) - parte(0.1))
  let yMin = Math.min(0, Math.max(parte(0), parte(0.1) - folga))
  let yMax = Math.max(0, Math.min(parte(1), parte(0.9) + folga))
  if (yMax - yMin < 1e-9) [yMin, yMax] = [yMin - 1, yMax + 1]
  const margem = (yMax - yMin) * 0.08
  return { pontos, yMin: yMin - margem, yMax: yMax + margem }
}

/** Uma batida desenhada por pontos-chave (x, y), com y para baixo e linha de base em 0. */
function batida(chaves: Ponto[], fase: number): number {
  const i = chaves.findIndex(([x]) => x >= fase)
  const [x1, y1] = chaves[i]!
  const [x0, y0] = chaves[i - 1] ?? chaves[0]!
  return x1 === x0 ? y1 : y0 + ((y1 - y0) * (fase - x0)) / (x1 - x0)
}

// Ritmo normal: P pequena, QRS estreito e alto, T arredondada.
const NORMAL: Ponto[] = [
  [0, 0], [9, 0], [12, -4], [14, -5], [16, -4], [19, 0], [23, 0], [25, 4], [28, -30], [31, 9], [33, 0],
  [40, 0], [43, -6], [46, -10], [49, -7], [53, 0], [60, 0],
]
// Taquicardia ventricular: complexos largos, rápidos e iguais, sem onda P.
const TAQUICARDIA: Ponto[] = [[0, 0], [4, -8], [10, -28], [13, -25], [20, 17], [24, 13], [30, 0]]

const onda = (x: number, ciclos: number, fase = 0) => Math.sin((2 * Math.PI * ciclos * x) / 360 + fase)

const ALTURA: Record<Ritmo, (x: number) => number> = {
  normal: (x) => batida(NORMAL, x % 60),
  'taquicardia-ventricular': (x) => batida(TAQUICARDIA, x % 30),
  // Ondas de tamanhos e distâncias desiguais, sem QRS. Fecham o ciclo a cada 360.
  'fibrilacao-ventricular': (x) =>
    13 * onda(x, 11) * (0.65 + 0.35 * onda(x, 3)) + 8 * onda(x, 19, 1) + 4 * onda(x, 29, 2),
  assistolia: (x) => 1.2 * onda(x, 3) + 0.5 * onda(x, 7, 1),
}

/** Duas voltas de 360, para o traço correr sem emenda. A linha de base fica em y = 40. */
export function ecgPontos(ritmo: Ritmo): Ponto[] {
  return Array.from({ length: 721 }, (_, x) => [x, Math.round((40 + ALTURA[ritmo](x % 360)) * 10) / 10])
}

export const caminho = (pontos: (Ponto | null)[]): string =>
  pontos
    .map((p, i) => (p ? `${i > 0 && pontos[i - 1] ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}` : ''))
    .join('')

/** Corta o texto nas partes comentadas; `nota` é o índice da parte, ou nulo. */
export function segmentar(texto: string, partes: string[]): { texto: string; nota: number | null }[] {
  const marcas: { de: number; ate: number; nota: number }[] = []
  partes.forEach((parte, nota) => {
    const de = texto.indexOf(parte)
    const ate = de + parte.length
    if (parte && de >= 0 && !marcas.some((m) => de < m.ate && ate > m.de)) marcas.push({ de, ate, nota })
  })

  const pedacos: { texto: string; nota: number | null }[] = []
  let fim = 0
  for (const { de, ate, nota } of marcas.sort((a, b) => a.de - b.de)) {
    if (de > fim) pedacos.push({ texto: texto.slice(fim, de), nota: null })
    pedacos.push({ texto: texto.slice(de, ate), nota })
    fim = ate
  }
  if (fim < texto.length) pedacos.push({ texto: texto.slice(fim), nota: null })
  return pedacos
}

/** A maior parte em comum, na mesma ordem: os índices dela em `a` e em `b`. */
export function emComum(a: string[], b: string[]): { emA: Set<number>; emB: Set<number> } {
  const quanto = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      quanto[i]![j] = a[i] === b[j] ? 1 + quanto[i + 1]![j + 1]! : Math.max(quanto[i + 1]![j]!, quanto[i]![j + 1]!)
  const emA = new Set<number>()
  const emB = new Set<number>()
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      emA.add(i++)
      emB.add(j++)
    } else if (quanto[i + 1]![j]! >= quanto[i]![j + 1]!) i++
    else j++
  }
  return { emA, emB }
}

/** Uma linha da conta cortada no que é novo e no que já estava na anterior. */
export function mudancas(antes: string, depois: string): { texto: string; novo: boolean }[] {
  const cortar = (t: string) => t.match(/\s+|[\p{L}\p{N}.,]+|./gu) ?? []
  const pedacos = cortar(depois)
  const { emB } = emComum(cortar(antes), pedacos)
  const juntos: { texto: string; novo: boolean }[] = []
  pedacos.forEach((texto, i) => {
    const ultimo = juntos.at(-1)
    // O espaço só entra no grifo entre dois pedaços novos.
    const novo = texto.trim() ? !emB.has(i) : i > 0 && !emB.has(i - 1) && i + 1 < pedacos.length && !emB.has(i + 1)
    if (ultimo?.novo === novo) ultimo.texto += texto
    else juntos.push({ texto, novo })
  })
  return juntos
}

/** O maior "número redondo" (1, 2 ou 5 vezes uma potência de 10) até `n`. */
export function redondo(n: number): number {
  const base = 10 ** Math.floor(Math.log10(n))
  return (n / base >= 5 ? 5 : n / base >= 2 ? 2 : 1) * base
}
const redondoAcima = (n: number) => {
  const r = redondo(n)
  return r >= n * (1 - 1e-9) ? r : redondo(r * 2.5)
}
/** Tira o resto da conta em binário: 0,30000000000000004 vira 0,3. */
export const limpar = (n: number) => Number(n.toPrecision(12)) || 0

export type Controle = { letra: 'a' | 'b' | 'c'; limite: number; passo: number }

/** Até onde cada número da fórmula pode ir, sem a curva perder o sentido no trecho desenhado. */
export function controlesDaFuncao(d: DiagramaFuncao): Controle[] {
  const { yMin, yMax } = amostrar(d)
  const altura = yMax - yMin
  const longe = Math.max(Math.abs(d.xMin), Math.abs(d.xMax)) || 1
  const minimo = {
    linear: { a: altura / longe, b: altura / 2 },
    quadratica: { a: altura / longe ** 2, b: altura / longe, c: altura / 2 },
    seno: { a: altura / 2, b: 2 / longe, c: altura / 2 },
    exponencial: { a: altura / 4, b: 1 / longe, c: altura / 2 },
  }[d.forma]
  return (Object.entries(minimo) as [Controle['letra'], number][]).map(([letra, m]) => {
    const limite = redondoAcima(Math.max(2 * Math.abs(d[letra]), m))
    return { letra, limite, passo: limpar(redondo(limite / 40)) }
  })
}
