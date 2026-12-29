import { useState, type ReactNode } from 'react'

/** Botão que pede um segundo clique quando há o que perder. */
export function EmDoisPassos(props: {
  className: string
  /** Texto do segundo clique; nulo quando um só basta. */
  confirmacao: string | null
  ocupado: boolean
  /** O que ocupa é o pedido deste botão. */
  esperando?: boolean
  aoConfirmar: () => void
  children: ReactNode
  'data-oai-siwc-button'?: boolean
}) {
  const [confirmando, setConfirmando] = useState(false)
  const pedindo = confirmando && props.confirmacao !== null
  return (
    <button
      type="button"
      className={pedindo ? `${props.className} perigo` : props.className}
      disabled={props.ocupado}
      aria-busy={props.esperando || undefined}
      data-oai-siwc-button={props['data-oai-siwc-button'] || undefined}
      onClick={() => {
        const direto = props.confirmacao === null || confirmando
        setConfirmando(!direto)
        if (direto) props.aoConfirmar()
      }}
      onBlur={() => setConfirmando(false)}
    >
      {pedindo ? props.confirmacao : props.children}
    </button>
  )
}
