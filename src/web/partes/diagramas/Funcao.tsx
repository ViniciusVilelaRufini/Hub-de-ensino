// Gráfico calculado pelo site: eixos, depois a curva, depois as raízes.
import { useId } from 'react'
import { amostrar, caminho, formula, numero, raizes, valor, type DiagramaFuncao, type Ponto } from './calculos'
import { Parte, type Desenho } from './Quadro'

const LARGURA = 360
const ALTO = 200

function Grafico({ d, marcadas }: { d: DiagramaFuncao; marcadas: number[] }) {
  const recorte = useId()
  const { pontos, yMin, yMax } = amostrar(d)
  if (pontos.every((p) => p === null)) return <p>Não dá para desenhar este gráfico.</p>

  const px = (x: number) => 10 + ((x - d.xMin) / (d.xMax - d.xMin)) * (LARGURA - 20)
  const py = (y: number) => 10 + ((yMax - y) / (yMax - yMin)) * (ALTO - 20)
  // Fora da faixa o traço é recortado; o limite evita coordenadas gigantes no SVG.
  const limite = (y: number) => Math.max(-ALTO, Math.min(2 * ALTO, py(y)))
  const curva = caminho(pontos.map((p): Ponto | null => p && [px(p[0]), limite(p[1])]))
  const eixoY = px(d.xMin <= 0 && d.xMax >= 0 ? 0 : d.xMin)

  return (
    <svg viewBox={`0 0 ${LARGURA} ${ALTO}`} aria-hidden="true">
      <clipPath id={recorte}>
        <rect width={LARGURA} height={ALTO} />
      </clipPath>
      <Parte i={0} as="g">
        <path className="eixo" d={`M4 ${py(0)}H${LARGURA - 4}M${eixoY} 4V${ALTO - 4}`} />
        <text x={LARGURA - 4} y={py(0) - 6} textAnchor="end">x</text>
        <text x={eixoY + 8} y={14}>y</text>
      </Parte>
      <Parte i={1} as="path" className="tracado" clipPath={`url(#${recorte})`} pathLength={1} d={curva} />
      <Parte i={3} as="g" className="raizes">
        {marcadas.map((x, i) => {
          // O rótulo fica do lado de fora da raiz, no lado do eixo em que a curva não está.
          const lado = i === 0 ? -1 : 1
          const curvaEmCima = valor(d, x + (lado * (d.xMax - d.xMin)) / 40) > 0
          return (
            <g key={x}>
              <circle cx={px(x)} cy={py(valor(d, x))} r="5" />
              {marcadas.length <= 2 && (
                <text x={px(x) + lado * 7} y={py(0) + (curvaEmCima ? 17 : -8)} textAnchor={lado < 0 ? 'end' : 'start'}>
                  x = {numero(x)}
                </text>
              )}
            </g>
          )
        })}
      </Parte>
    </svg>
  )
}

const emLista = (itens: string[]) =>
  itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`

export function funcao(d: DiagramaFuncao): Desenho {
  const marcadas = d.marcarRaizes ? raizes(d).filter((x) => x >= d.xMin && x <= d.xMax) : []
  const todas = d.marcarRaizes ? raizes(d) : []
  const frase = !d.marcarRaizes
    ? ''
    : todas.length === 0
      ? 'Não cruza o eixo x.'
      : `${todas.length === 1 ? 'Raiz' : 'Raízes'}: ${emLista(todas.map((x) => `x = ${numero(x)}`))}`
  return {
    titulo: 'Gráfico da função',
    descricao: `Gráfico de ${formula(d)}, para x de ${numero(d.xMin)} a ${numero(d.xMax)}. ${frase}`,
    etapas: 4,
    corpo: (
      <div className="funcao">
        <Parte i={0} as="p" className="formula">
          {formula(d)}
        </Parte>
        <Grafico d={d} marcadas={marcadas} />
        {frase && (
          <Parte i={3} as="p" className="frase-raizes">
            {frase}
          </Parte>
        )}
      </div>
    ),
  }
}
