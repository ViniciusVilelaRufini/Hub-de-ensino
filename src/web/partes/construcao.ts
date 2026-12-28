// A construção por partes: quantas já entraram. O desenho de cada entrada é do CSS.
import { useEffect, useState, useSyncExternalStore } from 'react'

export type Movimento = { tocando: boolean; pular: boolean } // pular = mostrar já o estado final

const REDUZIDO = '(prefers-reduced-motion: reduce)'

export function useMovimentoReduzido(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const consulta = window.matchMedia?.(REDUZIDO)
      consulta?.addEventListener('change', avisar)
      return () => consulta?.removeEventListener('change', avisar)
    },
    () => window.matchMedia?.(REDUZIDO).matches ?? false,
  )
}

type Estado = {
  chave: string
  etapa: number
  /** Chegou ao fim de um salto: nada deve ser animado. */
  direto: boolean
  /** Um "Ver de novo", que anda mesmo com o vídeo pausado. */
  repetindo: boolean
}

export function useConstrucao(chave: string, etapas: number, { tocando, pular }: Movimento) {
  const reduzido = useMovimentoReduzido()
  const inteiro = pular || reduzido
  const novo = (): Estado => ({ chave, etapa: inteiro ? etapas : 0, direto: inteiro, repetindo: false })

  const [estado, setEstado] = useState(novo)
  let atual = estado
  if (estado.chave !== chave) atual = novo()
  else if (inteiro && !estado.repetindo && estado.etapa < etapas) atual = { ...estado, etapa: etapas, direto: true }
  if (atual !== estado) setEstado(atual)

  const correndo = atual.etapa < etapas && (tocando || atual.repetindo)
  // Com folga para a última animação, tudo acaba antes de 4 s.
  const passo = Math.min(600, Math.floor(3400 / Math.max(1, etapas)))

  useEffect(() => {
    if (!correndo) return
    const espera = setTimeout(() => setEstado((e) => ({ ...e, etapa: e.etapa + 1 })), passo)
    return () => clearTimeout(espera)
  }, [correndo, atual.chave, atual.etapa, passo])

  return {
    etapa: atual.etapa,
    direto: atual.direto,
    /** As animações em curso devem congelar. */
    parado: !tocando && !atual.repetindo,
    repetir: () => {
      if (!reduzido) setEstado({ chave, etapa: 0, direto: false, repetindo: true })
    },
  }
}
