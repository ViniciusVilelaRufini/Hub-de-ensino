// Gráfico calculado pelo site: eixos, depois a curva, depois as raízes.
import { useId } from 'react'
import { amostrar, caminho, formula, nula, numero, raizes, raizesCortadas, rotulos, valor, type DiagramaFuncao, type Ponto } from './calculos'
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
  // Duas raízes que se escrevem igual levam um rótulo só; muitas, nenhum.
  const rotulaveis = marcadas.length > 2 ? [] : marcadas.filter((x, i) => i === 0 || numero(x) !== numero(marcadas[0]!))
  const textos = rotulaveis.map((x) => `x = ${numero(x)}`)
  const lugares = rotulos(rotulaveis.map(px), textos, LARGURA)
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
  const lista = todas.map((x) => `x = ${numero(x)}`)
  return `${inicio}: ${raizesCortadas(d) ? `${lista.join(', ')}, entre outras` : emLista(lista)}`
}

export function funcao(d: DiagramaFuncao): Desenho {
  const marcadas = d.marcarRaizes && !nula(d) ? raizes(d).filter((x) => x >= d.xMin && x <= d.xMax) : []
  const frase = fraseDasRaizes(d)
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
