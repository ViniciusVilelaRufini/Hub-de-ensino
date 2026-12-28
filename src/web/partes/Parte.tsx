// Uma parte da pesquisa: pede, mostra e falha sem depender das outras.
import { useEffect, useState, type ReactNode } from 'react'
import { pesquisar } from '../api'

export type Parte<T, E = never> = { itens: T[] } | { erro: E | 'indisponivel' } | null

/** Sair da tela ou mudar a pergunta cancela o pedido. */
export function useParte<T, E = never>(nome: 'hub' | 'videos' | 'artigos', q: string): Parte<T, E> {
  const [parte, setParte] = useState<Parte<T, E>>(null)
  useEffect(() => {
    const pedido = new AbortController()
    setParte(null)
    pesquisar<T, E>(nome, q, pedido.signal).then(
      (r) => !pedido.signal.aborted && setParte(r.ok ? { itens: r.valor } : { erro: r.erro }),
      () => !pedido.signal.aborted && setParte({ erro: 'indisponivel' }),
    )
    return () => pedido.abort()
  }, [nome, q])
  return parte
}

export function Secao({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <section className="parte-da-pesquisa" aria-label={nome}>
      <h2>{nome}</h2>
      <div aria-live="polite">{children}</div>
    </section>
  )
}
