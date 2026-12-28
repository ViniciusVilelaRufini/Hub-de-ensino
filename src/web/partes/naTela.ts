// Para o desenho começar quando a pessoa chega até ele, e não fora da vista.
import { useEffect, useState } from 'react'

/** `ref` vai no elemento vigiado; `visto` fica verdadeiro na primeira vez que ele aparece. */
export function useNaTela() {
  const [alvo, ref] = useState<Element | null>(null)
  const [visto, setVisto] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (!alvo || visto) return
    const olho = new IntersectionObserver((entradas) => entradas.some((e) => e.isIntersecting) && setVisto(true), { threshold: 0.2 })
    olho.observe(alvo)
    return () => olho.disconnect()
  }, [alvo, visto])

  return { ref, visto }
}
