// O relógio simulado que faz as vezes do player na demonstração.
import { useEffect, useState } from 'react'

export function useRelogio(duracao: number, inicio: number) {
  const [t, setT] = useState(inicio)
  const [tocando, setTocando] = useState(false)
  const [velocidade, setVelocidade] = useState<1 | 2>(1)
  const correndo = tocando && t < duracao
  // Chegou ao fim: um salto depois não volta a tocar sozinho.
  if (tocando && t >= duracao) setTocando(false)

  useEffect(() => {
    if (!correndo) return
    const id = setInterval(() => setT((agora) => Math.min(duracao, agora + 0.25 * velocidade)), 250)
    return () => clearInterval(id)
  }, [correndo, velocidade, duracao])

  return {
    t,
    tocando: correndo,
    velocidade,
    setVelocidade,
    ir: setT,
    alternar: () => setTocando(!correndo),
    recomecar: (em: number) => {
      setT(em)
      setTocando(false)
    },
  }
}
