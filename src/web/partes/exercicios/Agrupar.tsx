// Separar em grupos: cada exemplo sai das peças soltas e entra no grupo dele.
import { useEffect, useRef, useState } from 'react'
import type { De } from './montar'
import { Caneta, focarVizinha, seta, useArrasto, useMedidos, useMostrarResposta, useVoo, type PropsDeExercicio } from './mexer'

/** O lugar 0 são as peças soltas; os outros, os grupos. */
type Lugares = string[][]
const SOLTAS = 'Peças soltas'

const colocarEm = (lugares: Lugares, id: string, para: number): Lugares =>
  lugares.map((itens, i) => (i === para ? (itens.includes(id) ? itens : [...itens, id]) : itens.filter((t) => t !== id)))
const ondeEsta = (lugares: Lugares, id: string) => lugares.findIndex((itens) => itens.includes(id))

export function Agrupar({ exercicio, conferido, aoMudar }: PropsDeExercicio<De<'agrupar'>>) {
  const { grupos, pecas } = exercicio
  const [lugares, setLugares] = useState<Lugares>(() => [pecas, ...grupos.map(() => [])])
  const [levantada, setLevantada] = useState<{ id: string; antes: Lugares } | null>(null)
  const [alvo, setAlvo] = useState<number | null>(null)
  const [fala, setFala] = useState('')
  const quadro = useRef<HTMLDivElement>(null)
  const tamanho = useRef({ width: 0, height: 0 })
  const fotografar = useVoo(quadro)
  const corrigido = useMostrarResposta(conferido)
  const livre = conferido === null

  const certoDe = (id: string) => 1 + grupos.findIndex((g) => g.itens.includes(id))
  const fora = pecas.filter((id) => ondeEsta(lugares, id) !== certoDe(id))
  const mostrados = corrigido ? fora.reduce((l, id) => colocarEm(l, id, certoDe(id)), lugares) : lugares
  const jaCorrigido = useRef(false)
  if (corrigido && !jaCorrigido.current) {
    jaCorrigido.current = true
    fotografar()
  }

  useEffect(() => {
    const resposta = grupos.map((g) => `${g.nome}: ${g.itens.join(', ')}`).join('; ')
    aoMudar(lugares[0]!.length === 0 ? { certo: fora.length === 0, resposta: `O certo é: ${resposta}.`, cenaId: exercicio.cenaId } : null)
  }, [lugares])

  const nomeDo = (lugar: number) => (lugar === 0 ? SOLTAS : grupos[lugar - 1]!.nome)
  const colocar = (id: string, para: number) => {
    fotografar()
    setLugares(colocarEm(lugares, id, para))
    setFala(`${id}, em ${nomeDo(para)}`)
  }

  const lugarEm = (x: number, y: number) => {
    const achado = [...quadro.current!.querySelectorAll<HTMLElement>('[data-lugar]')].find((el) => {
      const r = el.getBoundingClientRect()
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    })
    return achado ? Number(achado.dataset.lugar) : null
  }
  const { arraste, ligar } = useArrasto(livre, {
    pegou: (id) => {
      setLevantada(null)
      const el = quadro.current!.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)
      if (el) tamanho.current = { width: el.offsetWidth, height: el.offsetHeight }
    },
    moveu: ({ x, y }) => setAlvo(lugarEm(x, y)),
    soltou: ({ id, x, y }) => {
      // Fora de qualquer grupo, a peça volta para onde estava.
      colocar(id, lugarEm(x, y) ?? ondeEsta(lugares, id))
      setAlvo(null)
    },
    cancelou: () => setAlvo(null),
  })

  const tocar = (id: string, lugar: number) => {
    if (!livre) return
    // Com uma peça na mão, tocar em outra dentro de um grupo é escolher o grupo.
    if (levantada && levantada.id !== id && lugar > 0 && ondeEsta(lugares, levantada.id) !== lugar) return destino(lugar)
    if (levantada?.id === id) {
      setLevantada(null)
      return setFala(`${id} solta em ${nomeDo(lugar)}`)
    }
    setLevantada({ id, antes: lugares })
    setFala(`${id} levantada. Setas trocam de grupo, Enter solta, Esc cancela.`)
  }
  const destino = (lugar: number) => {
    if (!levantada || !livre) return
    colocar(levantada.id, lugar)
    setLevantada(null)
  }

  const peca = (id: string, lugar: number) => {
    const estaFora = conferido === 'errado' && fora.includes(id)
    const pega = arraste?.id === id
    return (
      <li key={id}>
        <button
          type="button"
          data-id={id}
          className={`peca ficha${pega ? ' na-mao' : levantada?.id === id ? ' levantada' : ''}${estaFora ? ' fora' : ''}${estaFora && !corrigido ? ' balanca' : ''}`}
          aria-pressed={levantada?.id === id}
          aria-disabled={!livre || undefined}
          style={pega ? { transform: `translate(${arraste.dx}px, ${arraste.dy}px)` } : undefined}
          onClick={(e) => {
            e.stopPropagation()
            tocar(id, lugar)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && levantada) {
              fotografar()
              setLugares(levantada.antes)
              setLevantada(null)
              return setFala('Movimento cancelado')
            }
            const passo = seta(e)
            if (!passo) return
            e.preventDefault()
            if (levantada?.id !== id || !livre) return focarVizinha(quadro.current, passo)
            const para = lugar + passo
            if (para >= 0 && para < lugares.length) colocar(id, para)
          }}
          {...ligar(id)}
        >
          <span className="peca-texto">{id}</span>
          {estaFora && corrigido && (
            <small className="era">
              <span aria-hidden="true">✗ </span>você pôs em {nomeDo(ondeEsta(lugares, id))}
            </small>
          )}
        </button>
      </li>
    )
  }

  // Certo: um risco embaixo de cada exemplo, grupo por grupo.
  const riscos = useMedidos(
    quadro,
    (raiz, caixa) =>
      conferido !== 'certo'
        ? []
        : grupos.map((_, g) =>
            [...raiz.querySelectorAll(`[data-lugar="${g + 1}"] [data-id]`)]
              .map((el) => {
                const r = el.getBoundingClientRect()
                const [x, y, l] = [r.left - caixa.left, r.bottom - caixa.top, r.width]
                return `M${x + 6} ${y - 5}C${x + l * 0.3} ${y - 9} ${x + l * 0.6} ${y - 1} ${x + l - 6} ${y - 6}`
              })
              .join(''),
          ),
    [conferido],
  )

  const vaga = (lugar: number) => arraste && alvo === lugar && ondeEsta(lugares, arraste.id) !== lugar && <li className="vaga" style={tamanho.current} aria-hidden="true" />
  return (
    <div className={`agrupar${levantada ? ' escolhendo' : ''}`} ref={quadro}>
      <div role="group" aria-label={SOLTAS} data-lugar={0} className={`soltas${alvo === 0 ? ' por-cima' : ''}`} onClick={() => destino(0)}>
        <ul>
          {mostrados[0]!.map((id) => peca(id, 0))}
          {vaga(0)}
        </ul>
        {mostrados[0]!.length === 0 && livre && !arraste && <p>Tudo separado. Agora é conferir.</p>}
      </div>
      <div className="grupos">
        {grupos.map((g, i) => (
          <div key={g.nome} role="group" aria-label={g.nome} data-lugar={i + 1} className={`grupo grupo-${i + 1}${alvo === i + 1 ? ' por-cima' : ''}`} onClick={() => destino(i + 1)}>
            {/* O clique sobe para o grupo inteiro; o botão existe para o teclado e o leitor de tela. */}
            <button type="button" className="nome-do-grupo" aria-disabled={!levantada || undefined}>
              {g.nome}
            </button>
            <ul>
              {mostrados[i + 1]!.map((id) => peca(id, i + 1))}
              {vaga(i + 1)}
            </ul>
          </div>
        ))}
      </div>
      <Caneta caminhos={riscos} />
      <p className="so-leitor" aria-live="assertive">
        {fala}
      </p>
    </div>
  )
}
