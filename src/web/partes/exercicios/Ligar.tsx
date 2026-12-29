// Ligar a palavra ao significado: um traço de caneta sai de uma e chega na outra.
import { useEffect, useRef, useState } from 'react'
import type { De } from './montar'
import { Caneta, seta, useArrasto, useMedidos, useMostrarResposta, type PropsDeExercicio } from './mexer'

type Lado = 'termo' | 'significado'
type Ponta = { lado: Lado; texto: string }
const outro = (lado: Lado): Lado => (lado === 'termo' ? 'significado' : 'termo')
const chave = ({ lado, texto }: Ponta) => `${lado}:${texto}`

const curva = (x1: number, y1: number, x2: number, y2: number) => {
  const vao = (x2 - x1) * 0.5
  return `M${x1} ${y1}C${x1 + vao} ${y1 + 3} ${x2 - vao} ${y2 - 3} ${x2} ${y2}`
}

export function Ligar({ exercicio, conferido, aoMudar }: PropsDeExercicio<De<'ligar'>>) {
  const { pares, pecas } = exercicio
  /** Termo → significado. */
  const [ligacoes, setLigacoes] = useState<Record<string, string>>({})
  const [levantada, setLevantada] = useState<Ponta | null>(null)
  const [alvo, setAlvo] = useState<Ponta | null>(null)
  const [fala, setFala] = useState('')
  const quadro = useRef<HTMLDivElement>(null)
  const corrigido = useMostrarResposta(conferido)
  const livre = conferido === null

  const errados = pares.filter((p) => ligacoes[p.termo] !== p.significado)
  const completo = pares.every((p) => ligacoes[p.termo])
  useEffect(() => {
    aoMudar(
      completo
        ? {
            certo: errados.length === 0,
            resposta: `Os pares certos são: ${pares.map((p) => `${p.termo}: ${p.significado}`).join('; ')}`,
            cenaId: errados[0]?.cenaId ?? exercicio.cenaId,
          }
        : null,
    )
  }, [ligacoes])

  /** O que está ligado na tela: depois da correção, os pares certos. */
  const nasLinhas = corrigido ? Object.fromEntries(pares.map((p) => [p.termo, p.significado])) : ligacoes
  const parDe = ({ lado, texto }: Ponta) =>
    lado === 'termo' ? nasLinhas[texto] : Object.keys(nasLinhas).find((termo) => nasLinhas[termo] === texto)
  const botoes = (lado: Lado) => [...quadro.current!.querySelectorAll<HTMLElement>(`[data-lado="${lado}"]`)]
  const focar = (p: Ponta) => botoes(p.lado).find((b) => b.dataset.id === chave(p))?.focus()

  const ligarPar = (a: Ponta, b: Ponta) => {
    const [termo, significado] = a.lado === 'termo' ? [a.texto, b.texto] : [b.texto, a.texto]
    // Cada ponta tem uma ligação só: a nova desfaz as antigas.
    const resto = Object.entries(ligacoes).filter(([t, s]) => t !== termo && s !== significado)
    const novas = Object.fromEntries([...resto, [termo, significado]])
    setLigacoes(novas)
    setFala(`${termo} ligada a ${significado}`)
    return novas
  }

  const pontaEm = (x: number, y: number, lado: Lado): Ponta | null => {
    const achado = botoes(lado).find((el) => {
      const r = el.getBoundingClientRect()
      return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 4 && y <= r.bottom + 4
    })
    return achado ? { lado, texto: achado.dataset.texto! } : null
  }
  const lerChave = (id: string): Ponta => {
    const corte = id.indexOf(':')
    return { lado: id.slice(0, corte) as Lado, texto: id.slice(corte + 1) }
  }
  const { arraste, ligar } = useArrasto(livre, {
    pegou: (id) => setLevantada(lerChave(id)),
    moveu: ({ id, x, y }) => setAlvo(pontaEm(x, y, outro(lerChave(id).lado))),
    soltou: ({ id, x, y }) => {
      const de = lerChave(id)
      const ate = pontaEm(x, y, outro(de.lado))
      if (ate) ligarPar(de, ate)
      setLevantada(null)
      setAlvo(null)
    },
    cancelou: () => {
      setLevantada(null)
      setAlvo(null)
    },
  })

  const tocar = (ponta: Ponta, noTeclado: boolean) => {
    if (!livre) return
    if (levantada && levantada.lado !== ponta.lado) {
      const novas = ligarPar(levantada, ponta)
      setLevantada(null)
      const faltam = pares.find((p) => !novas[p.termo])
      if (noTeclado && faltam) focar({ lado: 'termo', texto: faltam.termo })
      return
    }
    if (levantada?.texto === ponta.texto) return setLevantada(null)
    setLevantada(ponta)
    setFala(`${ponta.texto} levantada. Escolha com quem ligar.`)
    // No teclado, o foco já passa para o outro lado, na primeira livre.
    if (!noTeclado) return
    const lado = outro(ponta.lado)
    const opcoes = lado === 'termo' ? pares.map((p) => p.termo) : pecas
    focar({ lado, texto: opcoes.find((texto) => !parDe({ lado, texto })) ?? opcoes[0]! })
  }

  const ponto = (caixa: DOMRect, p: Ponta) => {
    const r = botoes(p.lado).find((b) => b.dataset.id === chave(p))!.getBoundingClientRect()
    return [(p.lado === 'termo' ? r.right : r.left) - caixa.left, r.top - caixa.top + r.height / 2] as const
  }
  const linhas = useMedidos(
    quadro,
    (_, caixa) =>
      pares.map(({ termo }) => {
        const significado = nasLinhas[termo]
        return significado ? curva(...ponto(caixa, { lado: 'termo', texto: termo }), ...ponto(caixa, { lado: 'significado', texto: significado })) : ''
      }),
    [ligacoes, conferido, corrigido],
  )
  const [naMao] = useMedidos(
    quadro,
    (_, caixa) => {
      if (!arraste) return []
      const de = lerChave(arraste.id)
      const [x, y] = ponto(caixa, de)
      const [ax, ay] = alvo ? ponto(caixa, alvo) : [arraste.x - caixa.left, arraste.y - caixa.top]
      return [`M${x} ${y}Q${(x + ax) / 2} ${(y + ay) / 2 + 8} ${ax} ${ay}`]
    },
    [arraste, alvo],
  )

  const botao = (ponta: Ponta) => {
    const { lado, texto } = ponta
    const par = parDe(ponta)
    const daqui = levantada?.lado === lado && levantada.texto === texto
    const estaFora = conferido === 'errado' && errados.some((p) => p[lado] === texto)
    const mira = alvo?.lado === lado && alvo.texto === texto
    return (
      <li key={texto}>
        <button
          type="button"
          data-id={chave(ponta)}
          data-lado={lado}
          data-texto={texto}
          className={`peca ponta ponta-${lado}${daqui ? ' levantada' : ''}${mira ? ' mira' : ''}${par ? ' presa' : ''}${estaFora ? ' fora' : ''}${estaFora && !corrigido ? ' balanca' : ''}`}
          aria-label={par ? `${texto}, ligada a ${par}${estaFora && corrigido ? ' (era outro par)' : ''}` : texto}
          aria-pressed={daqui}
          aria-disabled={!livre || undefined}
          onClick={(e) => tocar(ponta, e.detail === 0)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && levantada) {
              setLevantada(null)
              return focar(levantada)
            }
            const passo = seta(e)
            if (!passo) return
            e.preventDefault()
            const lateral = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
            const coluna = botoes(lateral ? outro(lado) : lado)
            const i = botoes(lado).indexOf(e.currentTarget)
            coluna[lateral ? Math.min(i, coluna.length - 1) : (i + passo + coluna.length) % coluna.length]?.focus()
          }}
          {...ligar(chave(ponta))}
        >
          <span className="peca-texto">{texto}</span>
          {estaFora && corrigido && lado === 'termo' && (
            <small className="era">
              <span aria-hidden="true">✗ </span>era outro par
            </small>
          )}
        </button>
      </li>
    )
  }

  return (
    <div className={`ligar${arraste ? ' arrastando' : ''}`} ref={quadro}>
      <ul aria-label="Palavras">{pares.map((p) => botao({ lado: 'termo', texto: p.termo }))}</ul>
      <ul aria-label="Significados">{pecas.map((texto) => botao({ lado: 'significado', texto }))}</ul>
      {/* A chave refaz o traço: as linhas certas são desenhadas de novo. */}
      <Caneta key={`${conferido} ${corrigido}`} caminhos={linhas} className={conferido === 'errado' && !corrigido ? 'linhas erradas' : 'linhas'} />
      {arraste && naMao && <Caneta caminhos={[naMao]} className="na-mao" />}
      <p className="so-leitor" aria-live="assertive">
        {fala}
      </p>
    </div>
  )
}
