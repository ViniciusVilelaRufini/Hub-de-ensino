// Uma parte da pesquisa: pede, mostra e falha sem depender das outras.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { pesquisar } from '../api'

export type Parte<T, E = never> = { itens: T[]; incompleto?: true } | { erro: E | 'indisponivel' } | null

/** Sair da tela ou mudar a pergunta cancela o pedido. `vez` sobe quando a mesma busca é repetida. */
export function useParte<T, E = never>(nome: 'hub' | 'videos' | 'artigos', q: string, vez = 0): Parte<T, E> {
  const [parte, setParte] = useState<Parte<T, E>>(null)
  const [rodada, setRodada] = useState(0)
  const atual = useRef(parte)
  atual.current = parte
  // Repetir a busca refaz só o que falhou ou veio pela metade; o resto não gasta de novo.
  useEffect(() => {
    const p = atual.current
    if (p && ('erro' in p || p.incompleto)) setRodada((r) => r + 1)
  }, [vez])
  const pedida = useRef('')
  useEffect(() => {
    const pedido = new AbortController()
    const busca = `${nome}:${q}`
    // Na mesma busca, o que já está na tela fica (há explicações pagas ali dentro).
    const repetida = pedida.current === busca
    pedida.current = busca
    if (!repetida) setParte(null)
    const chegou = (nova: Parte<T, E>) => {
      if (pedido.signal.aborted) return
      setParte((antes) => (repetida && antes && 'itens' in antes && nova && 'erro' in nova ? antes : nova))
    }
    pesquisar<T, E>(nome, q, pedido.signal).then(
      (r) => chegou(r.ok ? { itens: r.valor, incompleto: r.incompleto } : { erro: r.erro }),
      () => chegou({ erro: 'indisponivel' }),
    )
    return () => pedido.abort()
  }, [nome, q, rodada])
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
