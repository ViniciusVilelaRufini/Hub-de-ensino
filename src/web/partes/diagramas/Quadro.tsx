// A moldura comum dos diagramas: título, "Ver de novo", descrição, a construção por partes e, depois
// dela, as peças que respondem ao toque.
import { createContext, useContext, useId, useState, type ElementType, type HTMLAttributes, type ReactNode, type SVGAttributes } from 'react'
import { useConstrucao, type Movimento } from '../construcao'

/** O que cada tipo de diagrama entrega à moldura. */
export type Desenho = {
  titulo: string
  /** Em palavras, para quem usa leitor de tela. */
  descricao: string
  /** Quantas partes entram, uma de cada vez. */
  etapas: number
  corpo: ReactNode
  /** Só nos desenhos feitos de peças. */
  pecas?: {
    dica: string
    /** As peças que acendem junto com a escolhida, e a ligação em palavras. */
    ver: (id: string) => { ligadas: string[]; nota: string }
  }
}

const Construcao = createContext({
  etapa: 0,
  direto: true,
  tocando: false,
  /** O desenho terminou e já responde. */
  pronto: false,
  escolhida: null as string | null,
  ligadas: [] as string[],
  escolher: (_id: string) => {},
  aoExplorar: () => {},
})

export const useTocando = () => useContext(Construcao).tocando
export const useQuadro = () => useContext(Construcao)

type PropsDaParte = HTMLAttributes<HTMLElement> & SVGAttributes<SVGElement> & { i: number; as?: ElementType }

/** Um pedaço que entra na etapa `i`. O conteúdo está no documento desde o começo. */
export function Parte({ i, as: Elemento = 'div', className = '', ...resto }: PropsDaParte) {
  const { etapa, direto } = useContext(Construcao)
  const estado = direto ? 'pronta' : etapa > i ? 'entrou' : 'espera'
  return <Elemento className={`parte ${estado} ${className}`} {...resto} />
}

/** Uma parte que se toca. O botão ocupa a peça toda, mas fica sem efeito até o desenho terminar. */
export function Peca({ id, as = 'li', children, ...resto }: PropsDaParte & { id: string }) {
  const { pronto, escolhida, ligadas, escolher } = useContext(Construcao)
  const situacao = escolhida === null ? '' : escolhida === id ? 'frente' : ligadas.includes(id) ? 'ligada' : 'recuada'
  return (
    <Parte as={as} data-peca={situacao} {...resto}>
      <button type="button" className="tocavel" aria-pressed={situacao === 'frente'} aria-disabled={!pronto || undefined} onClick={() => escolher(id)}>
        {children}
      </button>
      {situacao === 'frente' && (
        <svg className="risco" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength={1} d="M1 5C18 1 34 7 52 4S84 2 99 5" />
        </svg>
      )}
    </Parte>
  )
}

type PropsDoQuadro = Desenho & { chave: string; movimento: Movimento; aoExplorar?: () => void }

export function Quadro({ titulo, descricao, etapas, corpo, pecas, chave, movimento, aoExplorar = () => {} }: PropsDoQuadro) {
  const { etapa, direto, parado, reduzido, repetir } = useConstrucao(chave, etapas, movimento)
  const id = useId()
  // "Ver de novo" começa do zero também no que a pessoa mexeu.
  const [rodada, setRodada] = useState(0)
  const vez = `${rodada} ${chave}`
  const [toque, setToque] = useState<{ vez: string; id: string | null }>({ vez, id: null })
  const pronto = etapa >= etapas
  const escolhida = pronto && toque.vez === vez ? toque.id : null
  const visto = escolhida === null ? null : pecas?.ver(escolhida)

  const escolher = (peca: string) => {
    if (!pronto) return
    const soltar = peca === escolhida
    setToque({ vez, id: soltar ? null : peca })
    if (!soltar) aoExplorar()
  }

  return (
    <figure
      className={`quadro${parado ? ' parado' : ''}`}
      aria-label={titulo}
      aria-describedby={id}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && escolhida !== null) setToque({ vez, id: null })
      }}
    >
      <figcaption>
        <span>{titulo}</span>
        {!reduzido && (
          <button
            type="button"
            className="botao-leve"
            onClick={() => {
              setRodada(rodada + 1)
              repetir()
            }}
          >
            Ver de novo
          </button>
        )}
      </figcaption>
      <p id={id} className="so-leitor">
        {descricao}
      </p>
      <Construcao.Provider value={{ etapa, direto, tocando: movimento.tocando, pronto, escolhida, ligadas: visto?.ligadas ?? [], escolher, aoExplorar }}>
        <div className={`quadro-corpo${pronto ? ' responde' : ''}`} key={vez}>
          {corpo}
        </div>
      </Construcao.Provider>
      {/* O lugar da frase existe desde o começo, para nada pular quando ela chega. */}
      {pecas && (
        <p className={`ligacao${visto ? ' acesa' : ''}`} role="status">
          {pronto && (visto?.nota ?? pecas.dica)}
        </p>
      )}
    </figure>
  )
}
