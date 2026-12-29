// A construção por partes: quantas já entraram. O desenho de cada entrada é do CSS.
import { useEffect, useState, useSyncExternalStore } from 'react'

export type Movimento = {
  tocando: boolean
  /** Mostrar já o estado final. */
  pular: boolean
  /** Muda a cada salto no vídeo, mesmo dentro da mesma cena. */
  salto?: number
  /** Quanto esperar antes da primeira etapa, em ms: o texto vem antes do desenho. */
  atraso?: number
}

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
  /** Ainda no atraso, antes da primeira etapa. */
  esperando: boolean
  etapa: number
  /** Chegou ao fim de um salto: nada deve ser animado. */
  direto: boolean
  /** Um "Ver de novo": o pulo que já estava valendo não o completa. */
  repeticao: boolean
  /** Repetição pedida com o vídeo pausado: anda assim mesmo. */
  livre: boolean
  /** O que o movimento dizia da última vez, para perceber o que mudou. */
  tocando: boolean
  pular: boolean
  salto: number
}

export function useConstrucao(chave: string, etapas: number, { tocando, pular, salto = 0, atraso = 0 }: Movimento) {
  const reduzido = useMovimentoReduzido()
  const inteiro = pular || reduzido
  const novo = (): Estado => ({ chave, esperando: !inteiro && atraso > 0, etapa: inteiro ? etapas : 0, direto: inteiro, repeticao: false, livre: false, tocando, pular, salto })

  const [estado, setEstado] = useState(novo)
  let atual = estado
  if (estado.chave !== chave) atual = novo()
  else {
    const saltou = salto !== estado.salto || (pular && !estado.pular)
    if (saltou || tocando !== estado.tocando || pular !== estado.pular)
      atual = {
        ...estado,
        tocando,
        pular,
        salto,
        repeticao: estado.repeticao && !saltou,
        // Pausar o vídeo congela também a repetição.
        livre: estado.livre && !saltou && !(estado.tocando && !tocando),
      }
    if (inteiro && !atual.repeticao && atual.etapa < etapas) atual = { ...atual, etapa: etapas, direto: true }
  }
  if (atual !== estado) setEstado(atual)

  const correndo = atual.etapa < etapas && (tocando || atual.livre)
  // Com folga para a última animação, tudo acaba antes de 4 s.
  const passo = Math.min(600, Math.floor((3400 - atraso) / Math.max(1, etapas)))

  useEffect(() => {
    if (!correndo) return
    const espera = atual.esperando
      ? setTimeout(() => setEstado((e) => ({ ...e, esperando: false })), atraso)
      : setTimeout(() => setEstado((e) => ({ ...e, etapa: e.etapa + 1 })), passo)
    return () => clearTimeout(espera)
  }, [correndo, atual.chave, atual.etapa, atual.esperando, atraso, passo])

  return {
    etapa: atual.etapa,
    direto: atual.direto,
    /** As animações em curso devem congelar. */
    parado: !tocando && !atual.livre,
    reduzido,
    repetir: () => {
      if (!reduzido) setEstado({ ...atual, esperando: false, etapa: 0, direto: false, repeticao: true, livre: !tocando })
    },
  }
}
