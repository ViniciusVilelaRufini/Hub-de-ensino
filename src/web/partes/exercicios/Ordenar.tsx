// Pôr em ordem: passos, linha do tempo ou ciclo. A peça levanta, as outras abrem espaço, ela encaixa.
import { useEffect, useRef, useState } from 'react'
import type { De } from './montar'
import { foraDaOrdem, giroMaisProximo } from './montar'
import { Caneta, focarVizinha, seta, useArrasto, useMedidos, useMostrarResposta, useVoo, type PropsDeExercicio } from './mexer'

const mover = (ordem: string[], id: string, para: number) => {
  const resto = ordem.filter((t) => t !== id)
  return [...resto.slice(0, para), id, ...resto.slice(para)]
}

export function Ordenar({ exercicio, conferido, aoMudar }: PropsDeExercicio<De<'ordenar'>>) {
  const { certos, ciclo, quando } = exercicio
  const [ordem, setOrdem] = useState(exercicio.pecas)
  const [mexeu, setMexeu] = useState(false)
  /** A peça levantada por toque ou teclado, e a ordem para onde o Esc volta. */
  const [levantada, setLevantada] = useState<{ id: string; antes: string[] } | null>(null)
  const [fala, setFala] = useState('')
  const lista = useRef<HTMLOListElement>(null)
  const fotografar = useVoo(lista)
  const corrigido = useMostrarResposta(conferido)
  const livre = conferido === null

  const certa = giroMaisProximo(exercicio, ordem)
  const fora = foraDaOrdem(exercicio, ordem)
  const mostrada = corrigido ? certa : ordem
  // A resposta certa chega depois do balanço: as peças voam para ela.
  const jaCorrigido = useRef(false)
  if (corrigido && !jaCorrigido.current) {
    jaCorrigido.current = true
    fotografar()
  }

  useEffect(() => {
    aoMudar(mexeu ? { certo: fora.length === 0, resposta: `${ciclo || quando ? 'A ordem certa é' : 'A ordem da aula é'}: ${certa.join('; ')}.`, cenaId: exercicio.cenaId } : null)
  }, [ordem, mexeu])

  const colocar = (id: string, para: number) => {
    if (ordem.indexOf(id) === para) return
    fotografar()
    setOrdem(mover(ordem, id, para))
    setMexeu(true)
    setFala(`${id}, lugar ${para + 1} de ${ordem.length}`)
  }

  /** Onde estavam as peças quando o arraste começou, e para onde a arrastada vai. */
  const alturas = useRef<{ topo: number; alto: number }[]>([])
  const [alvo, setAlvo] = useState(0)
  /** A vizinha cede o lugar quando a borda da arrastada passa do meio dela. */
  const paraOnde = (de: number, dy: number) => {
    const { topo, alto } = alturas.current[de]!
    return alturas.current.filter((a, k) => {
      const meio = a.topo + a.alto / 2
      return k < de ? topo + dy >= meio : k > de && topo + alto + dy > meio
    }).length
  }
  const { arraste, ligar } = useArrasto(livre, {
    pegou: () => {
      setLevantada(null)
      alturas.current = [...lista.current!.children].map((li) => {
        const r = li.getBoundingClientRect()
        return { topo: r.top, alto: r.height }
      })
    },
    moveu: ({ id, dy }) => setAlvo(paraOnde(ordem.indexOf(id), dy)),
    soltou: ({ id, dy }) => {
      const de = ordem.indexOf(id)
      const para = paraOnde(de, dy)
      // Mesmo sem trocar de lugar, a peça volta voando.
      fotografar()
      if (para !== de) colocar(id, para)
    },
  })
  const de = arraste ? ordem.indexOf(arraste.id) : -1
  const deslocamento = (k: number) => {
    if (!arraste) return undefined
    if (k === de) return `translate(${arraste.dx * 0.15}px, ${arraste.dy}px)`
    const passo = (alturas.current[de]?.alto ?? 0) + 10
    if (k > de && k <= alvo) return `translateY(${-passo}px)`
    if (k < de && k >= alvo) return `translateY(${passo}px)`
    return undefined
  }

  const tocar = (id: string) => {
    if (!livre) return
    if (levantada && levantada.id !== id) {
      colocar(levantada.id, ordem.indexOf(id))
      setLevantada(null)
    } else if (levantada) {
      setLevantada(null)
      setFala(`${id} solta no lugar ${ordem.indexOf(id) + 1}`)
    } else {
      setLevantada({ id, antes: ordem })
      setFala(`${id} levantada. Setas movem, Enter solta, Esc cancela.`)
    }
  }

  // O traço passa por dentro das peças, de cima a baixo, onde ficava a pega.
  const traco = useMedidos(
    lista,
    (raiz, caixa) => {
      if (conferido !== 'certo') return []
      const pontos = [...raiz.children].map((li, i) => {
        const r = li.querySelector('.pega')!.getBoundingClientRect()
        return [r.left - caixa.left + r.width / 2 + (i % 2 ? 3 : -3), r.top - caixa.top + r.height / 2] as const
      })
      const [x0, y0] = pontos[0]!
      return [
        pontos.slice(1).reduce((d, [x, y], i) => {
          const [xa, ya] = pontos[i]!
          const dobra = i % 2 ? -10 : 10
          return `${d}C${xa + dobra} ${ya + (y - ya) * 0.35} ${x + dobra} ${ya + (y - ya) * 0.65} ${x} ${y}`
        }, `M${x0 + 3} ${y0 - 18}L${x0} ${y0}`),
      ]
    },
    [conferido],
  )

  return (
    <div className="ordenar">
      <ol ref={lista} aria-label="Sua ordem" className={`${arraste ? 'arrastando' : ''}${ciclo ? ' em-ciclo' : ''}`}>
        {mostrada.map((texto, k) => {
          const estaFora = conferido === 'errado' && fora.includes(texto)
          const pega = arraste?.id === texto
          return (
            <li key={texto}>
              <span className="casa" aria-hidden="true">
                {ciclo ? (k === mostrada.length - 1 ? '↺' : '↓') : k + 1}
              </span>
              <button
                type="button"
                data-id={texto}
                className={`peca${pega ? ' na-mao' : levantada?.id === texto ? ' levantada' : ''}${estaFora ? ' fora' : ''}${estaFora && !corrigido ? ' balanca' : ''}`}
                aria-pressed={levantada?.id === texto}
                aria-disabled={!livre || undefined}
                style={{ transform: deslocamento(k) }}
                onClick={() => tocar(texto)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && levantada) {
                    fotografar()
                    setOrdem(levantada.antes)
                    setLevantada(null)
                    return setFala('Movimento cancelado')
                  }
                  const passo = seta(e)
                  if (!passo) return
                  e.preventDefault()
                  if (levantada?.id !== texto || !livre) return focarVizinha(lista.current, passo)
                  const para = k + passo
                  if (para >= 0 && para < ordem.length) colocar(texto, para)
                }}
                {...ligar(texto)}
              >
                <span className="pega" aria-hidden="true" />
                <span className="peca-texto">{texto}</span>
                {conferido && quando && <small>{quando[certos.indexOf(texto)]}</small>}
                {estaFora && corrigido && (
                  <small className="era">
                    <span aria-hidden="true">✗ </span>você pôs em {ordem.indexOf(texto) + 1}º
                  </small>
                )}
              </button>
            </li>
          )
        })}
      </ol>
      <Caneta caminhos={traco} />
      <p className="so-leitor" aria-live="assertive">
        {fala}
      </p>
    </div>
  )
}
