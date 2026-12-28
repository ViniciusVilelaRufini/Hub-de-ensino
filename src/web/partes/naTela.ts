// Para o desenho começar quando a pessoa chega até ele, e não fora da vista.
import { useEffect, useState } from 'react'

const QUANTO = 0.2
/** Muitos degraus: um elemento mais alto que a tela nunca chega a um quinto dele à vista. */
const DEGRAUS = Array.from({ length: 21 }, (_, i) => i / 100)

/** `ref` vai no elemento vigiado; `visto` fica verdadeiro na primeira vez que ele aparece. */
export function useNaTela() {
  const [alvo, ref] = useState<Element | null>(null)
  const [visto, setVisto] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (!alvo || visto) return
    const olho = new IntersectionObserver(
      (entradas) => {
        const chegou = (e: IntersectionObserverEntry) =>
          e.isIntersecting && (e.intersectionRatio >= QUANTO || e.intersectionRect.height >= QUANTO * (e.rootBounds?.height ?? window.innerHeight))
        if (entradas.some(chegou)) setVisto(true)
      },
      { threshold: DEGRAUS },
    )
    olho.observe(alvo)
    return () => olho.disconnect()
  }, [alvo, visto])

  return { ref, visto }
}
