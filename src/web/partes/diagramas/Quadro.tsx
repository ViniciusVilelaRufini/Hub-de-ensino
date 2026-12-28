// A moldura comum dos diagramas: título, "Ver de novo", descrição e a construção por partes.
import { createContext, useContext, useId, type ElementType, type HTMLAttributes, type ReactNode, type SVGAttributes } from 'react'
import { useConstrucao, type Movimento } from '../construcao'

/** O que cada tipo de diagrama entrega à moldura. */
export type Desenho = {
  titulo: string
  /** Em palavras, para quem usa leitor de tela. */
  descricao: string
  /** Quantas partes entram, uma de cada vez. */
  etapas: number
  corpo: ReactNode
}

const Construcao = createContext({ etapa: 0, direto: true, tocando: false })

export const useTocando = () => useContext(Construcao).tocando

type PropsDaParte = HTMLAttributes<HTMLElement> & SVGAttributes<SVGElement> & { i: number; as?: ElementType }

/** Um pedaço que entra na etapa `i`. O conteúdo está no documento desde o começo. */
export function Parte({ i, as: Elemento = 'div', className = '', ...resto }: PropsDaParte) {
  const { etapa, direto } = useContext(Construcao)
  const estado = direto ? 'pronta' : etapa > i ? 'entrou' : 'espera'
  return <Elemento className={`parte ${estado} ${className}`} {...resto} />
}

export function Quadro({ titulo, descricao, etapas, corpo, chave, movimento }: Desenho & { chave: string; movimento: Movimento }) {
  const { etapa, direto, parado, reduzido, repetir } = useConstrucao(chave, etapas, movimento)
  const id = useId()
  return (
    <figure className={`quadro${parado ? ' parado' : ''}`} aria-label={titulo} aria-describedby={id}>
      <figcaption>
        <span>{titulo}</span>
        {!reduzido && (
          <button type="button" className="botao-leve" onClick={repetir}>
            Ver de novo
          </button>
        )}
      </figcaption>
      <p id={id} className="so-leitor">
        {descricao}
      </p>
      <Construcao.Provider value={{ etapa, direto, tocando: movimento.tocando }}>
        <div className="quadro-corpo" key={chave}>
          {corpo}
        </div>
      </Construcao.Provider>
    </figure>
  )
}
