// Gráfico calculado pelo site: eixos, depois a curva, depois as raízes. Pronto, um ponto anda pela
// curva e os números da fórmula a deformam.
import { useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { amostrar, caminho, casasDaFormula, casasDoPasso, controlesDaFuncao, formula, limpar, nula, numero, raizes, raizesCortadas, redondo, rotulos, valor, type DiagramaFuncao, type Ponto } from './calculos'
import { Parte, useQuadro, type Desenho } from './Quadro'

const LARGURA = 360
const ALTO = 200

const entre = (n: number, de: number, ate: number) => Math.min(ate, Math.max(de, n))
/** Até onde o dedo anda antes de se saber se ele quer o ponto ou rolar a página. */
const FOLGA = 6

const passoDoPonto = (d: DiagramaFuncao) => limpar(redondo((d.xMax - d.xMin) / 60)) || 1
const casasDoX = (d: DiagramaFuncao) => casasDoPasso(passoDoPonto(d))
const noTrecho = (d: DiagramaFuncao) => (d.marcarRaizes && !nula(d) ? raizes(d).filter((x) => x >= d.xMin && x <= d.xMax) : [])

/** A faixa de y: a do desenho original, que só cresce (até um tanto) para a curva mexida não fugir. */
function faixaDeY(original: DiagramaFuncao, d: DiagramaFuncao) {
  const base = amostrar(original)
  const altura = base.yMax - base.yMin
  const agora = amostrar(d)
  return {
    yMin: Math.max(base.yMin - altura, Math.min(base.yMin, agora.yMin)),
    yMax: Math.min(base.yMax + altura, Math.max(base.yMax, agora.yMax)),
  }
}

type PropsDoGrafico = {
  d: DiagramaFuncao
  original: DiagramaFuncao
  x: number
  /** O ponto só aparece quando já dá para mexer nele. */
  mexe: boolean
  aoMover: (x: number, pegou: boolean) => void
}

function Grafico({ d, original, x: xDoPonto, mexe, aoMover }: PropsDoGrafico) {
  const recorte = useId()
  const [pegando, setPegando] = useState(false)
  const gesto = useRef<{ ponteiro: number; x: number; y: number; vale: boolean } | null>(null)
  const { pontos } = amostrar(d)
  const { yMin, yMax } = faixaDeY(original, d)
  if (pontos.every((p) => p === null)) return <p>Não dá para desenhar este gráfico.</p>

  const marcadas = noTrecho(d)
  const casas = casasDoX(d)
  const px = (x: number) => 10 + ((x - d.xMin) / (d.xMax - d.xMin)) * (LARGURA - 20)
  const py = (y: number) => 10 + ((yMax - y) / (yMax - yMin)) * (ALTO - 20)
  // Fora da faixa o traço é recortado; o limite evita coordenadas gigantes no SVG.
  const limite = (y: number) => entre(py(y), -ALTO, 2 * ALTO)
  // Duas raízes que se escrevem igual levam um rótulo só; muitas, nenhum.
  const rotulaveis = marcadas.length > 2 ? [] : marcadas.filter((x, i) => i === 0 || numero(x, casas) !== numero(marcadas[0]!, casas))
  const textos = rotulaveis.map((x) => `x = ${numero(x, casas)}`)
  const lugares = rotulos(rotulaveis.map(px), textos, LARGURA)
  const tracar = (onde: (Ponto | null)[]) => caminho(onde.map((p): Ponto | null => p && [px(p[0]), limite(p[1])]))
  const eixoY = px(d.xMin <= 0 && d.xMax >= 0 ? 0 : d.xMin)
  const yDoPonto = valor(d, xDoPonto)
  const [cx, cy] = [px(xDoPonto), entre(py(yDoPonto), 4, ALTO - 4)]

  const seguir = (e: PointerEvent<SVGSVGElement>, pegou: boolean) => {
    if (!mexe && !pegou) return
    const { left, width } = e.currentTarget.getBoundingClientRect()
    if (!width) return
    const faixa = d.xMax - d.xMin
    const solto = d.xMin + ((((e.clientX - left) / width) * LARGURA - 10) / (LARGURA - 20)) * faixa
    // Perto de uma raiz, o ponto encaixa nela.
    const raiz = marcadas.find((r) => Math.abs(r - solto) < faixa * 0.015)
    const fino = redondo(faixa / 300)
    aoMover(raiz ?? entre(limpar(Math.round(solto / fino) * fino), d.xMin, d.xMax), pegou)
  }

  const largar = (e: PointerEvent) => {
    if (gesto.current?.ponteiro !== e.pointerId) return
    gesto.current = null
    setPegando(false)
  }

  return (
    <svg
      viewBox={`0 0 ${LARGURA} ${ALTO}`}
      aria-hidden="true"
      className={`grafico${mexe ? ' mexe' : ''}${pegando ? ' pegando' : ''}`}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        // O dedo pode estar só começando a rolar a página: espera para ver.
        const vale = e.pointerType !== 'touch'
        gesto.current = { ponteiro: e.pointerId, x: e.clientX, y: e.clientY, vale }
        e.currentTarget.setPointerCapture?.(e.pointerId)
        if (!vale) return
        setPegando(true)
        seguir(e, true)
      }}
      onPointerMove={(e) => {
        const g = gesto.current
        // Só passar o mouse já mostra x e y; fixar a cena, só quem pega o ponto.
        if (!g) return e.pointerType === 'mouse' && seguir(e, false)
        if (g.ponteiro !== e.pointerId) return
        const [dx, dy] = [Math.abs(e.clientX - g.x), Math.abs(e.clientY - g.y)]
        if (!g.vale && (dx < FOLGA || dx < dy)) return
        g.vale = true
        setPegando(true)
        seguir(e, true)
      }}
      onPointerUp={(e) => {
        const g = gesto.current
        if (g?.ponteiro !== e.pointerId) return
        // Um toque parado leva o ponto até ele; um deslize para cima ou para baixo, não.
        if (!g.vale && Math.hypot(e.clientX - g.x, e.clientY - g.y) < FOLGA) seguir(e, true)
        largar(e)
      }}
      onPointerCancel={largar}
      onLostPointerCapture={largar}
    >
      <clipPath id={recorte}>
        <rect width={LARGURA} height={ALTO} />
      </clipPath>
      <Parte i={0} as="g">
        <path className="eixo" d={`M4 ${py(0)}H${LARGURA - 4}M${eixoY} 4V${ALTO - 4}`} />
        <text x={LARGURA - 4} y={py(0) - 6} textAnchor="end">x</text>
        <text x={eixoY + 8} y={14}>y</text>
      </Parte>
      {d !== original && <path className="fantasma" clipPath={`url(#${recorte})`} d={tracar(amostrar(original).pontos)} />}
      <Parte i={1} as="path" className="tracado" clipPath={`url(#${recorte})`} pathLength={1} d={tracar(pontos)} />
      <Parte i={3} as="g" className="raizes">
        {marcadas.map((x) => (
          <circle key={x} cx={px(x)} cy={py(valor(d, x))} r="5" />
        ))}
        {rotulaveis.map((x, i) => {
          // O rótulo fica no lado do eixo em que a curva não está.
          const curvaEmCima = valor(d, x + ((i === 0 ? -1 : 1) * (d.xMax - d.xMin)) / 40) > 0
          const { x: onde, ancora, linha } = lugares[i]!
          return (
            <text key={x} x={onde} y={py(0) + (curvaEmCima ? 17 + 15 * linha : -8 - 15 * linha)} textAnchor={ancora}>
              {textos[i]}
            </text>
          )
        })}
      </Parte>
      {mexe && Number.isFinite(yDoPonto) && (
        <g className="ponto">
          <path className="guia" d={`M${cx} ${cy}V${entre(py(0), 0, ALTO)}M${cx} ${cy}H${eixoY}`} />
          <circle className="ponto-sombra" cx={cx + 2.5} cy={cy + 2.5} r="7" />
          <circle className="ponto-corpo" cx={cx} cy={cy} r="7" />
        </g>
      )}
    </svg>
  )
}

const emLista = (itens: string[]) =>
  itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`

/** O que se diz das raízes, por escrito. */
function fraseDasRaizes(d: DiagramaFuncao): string {
  if (!d.marcarRaizes) return ''
  if (nula(d)) return 'A função vale zero em todo x: todo ponto é raiz.'
  const todas = raizes(d)
  const seno = d.forma === 'seno'
  if (todas.length === 0) return seno ? 'Nenhuma raiz neste trecho.' : 'Não cruza o eixo x.'
  const inicio = seno ? 'Raízes neste trecho' : todas.length === 1 ? 'Raiz' : 'Raízes'
  const lista = todas.map((x) => `x = ${numero(x, casasDoX(d))}`)
  return `${inicio}: ${raizesCortadas(d) ? `${lista.join(', ')}, entre outras` : emLista(lista)}`
}

function FuncaoQueMexe({ dado }: { dado: DiagramaFuncao }) {
  const { pronto, aoExplorar } = useQuadro()
  // O mesmo objeto a cada desenho da tela: é por ele que se sabe se algo mudou.
  const [original] = useState(dado)
  const [d, setD] = useState(original)
  const faixa = original.xMax - original.xMin
  // Começa longe das raízes, onde o ponto não some em cima de outro.
  const [x, setX] = useState(() => limpar(original.xMin + faixa * 0.8))
  const controles = useRef(controlesDaFuncao(original)).current
  const frase = fraseDasRaizes(d)
  const casasDoNumero = useRef(casasDaFormula(original)).current
  const passo = passoDoPonto(original)
  const y = valor(d, x)
  const casas = casasDoX(original)
  // Uma curva muito baixa precisa de mais casas para o y não parecer sempre zero.
  const [{ yMin, yMax }] = useState(() => amostrar(original))
  const casasDoY = Math.max(casas, casasDoPasso(redondo((yMax - yMin) / 100)))
  const naRaiz = noTrecho(d).includes(x)
  const mudou = d !== original
  const daFormula = formula(d, casasDoNumero)
  if (!(faixa > 0))
    return (
      <div className="funcao">
        <p className="formula">{daFormula}</p>
        <p>Não dá para desenhar este gráfico.</p>
      </div>
    )

  return (
    <div className="funcao">
      <Parte i={0} as="p" className="formula">
        {daFormula}
      </Parte>
      <input
        type="range"
        className="so-leitor ponto-no-teclado"
        aria-label="Ponto na curva"
        aria-valuetext={`x = ${numero(x, casas)}, y = ${numero(y, casasDoY)}${naRaiz ? ', raiz' : ''}`}
        min={original.xMin}
        max={original.xMax}
        step={passo}
        value={x}
        onChange={(e) => {
          const novo = limpar(Number(e.target.value))
          setX(noTrecho(d).find((r) => Math.abs(r - novo) < passo / 2) ?? novo)
          aoExplorar()
        }}
      />
      <Grafico
        d={d}
        original={original}
        x={x}
        mexe={pronto}
        aoMover={(novo, pegou) => {
          setX(novo)
          if (pegou) aoExplorar()
        }}
      />
      <p className="leitura" aria-hidden="true">
        {pronto && Number.isFinite(y) && (
          <>
            <span>x = {numero(x, casas)}</span>
            <span>y = {numero(y, casasDoY)}</span>
            {naRaiz && <span className="e-raiz">raiz</span>}
          </>
        )}
      </p>
      {(frase || original.marcarRaizes) && (
        <Parte i={3} as="p" className="frase-raizes">
          {frase}
        </Parte>
      )}
      <div className="mexer">
        {controles.map(({ letra, limite, passo }) => (
          <label key={letra}>
            <span aria-hidden="true">
              <em>{letra}</em> = {numero(d[letra], casasDoNumero[letra])}
            </span>
            <input
              type="range"
              aria-label={letra}
              aria-valuetext={numero(d[letra], casasDoNumero[letra])}
              min={-limite}
              max={limite}
              step={passo}
              value={d[letra]}
              style={{ '--onde': `${entre((d[letra] + limite) / (2 * limite), 0, 1) * 100}%` } as CSSProperties}
              onChange={(e) => {
                const nova = { ...d, [letra]: limpar(Number(e.target.value)) }
                setD(nova.a === original.a && nova.b === original.b && nova.c === original.c ? original : nova)
                aoExplorar()
              }}
            />
          </label>
        ))}
        <button type="button" className="botao-leve" disabled={!mudou} onClick={() => setD(original)}>
          Voltar ao original
        </button>
      </div>
    </div>
  )
}

export function funcao(dado: DiagramaFuncao): Desenho {
  // Trecho escrito ao contrário: vale o mesmo pedaço.
  const d = dado.xMin > dado.xMax ? { ...dado, xMin: dado.xMax, xMax: dado.xMin } : dado
  return {
    titulo: 'Gráfico da função',
    descricao: `Gráfico de ${formula(d, casasDaFormula(d))}, para x de ${numero(d.xMin, casasDoX(d))} a ${numero(d.xMax, casasDoX(d))}. ${fraseDasRaizes(d)}`,
    etapas: 4,
    corpo: <FuncaoQueMexe dado={d} />,
  }
}
