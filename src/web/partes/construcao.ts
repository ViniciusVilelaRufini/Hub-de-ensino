// A construção por partes: quantas já entraram. O desenho de cada entrada é do CSS.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

export type Movimento = {
  tocando: boolean
  /** Mostrar já o estado final. */
  pular: boolean
  /** Muda a cada salto no vídeo, mesmo dentro da mesma cena. */
  salto?: number
  /** Quanto esperar antes da primeira etapa, em ms: o texto vem antes do desenho. */
  atraso?: number
  /** Quando a última etapa deve entrar, em ms desde o começo. */
  ate?: number
}

/** Com folga para a última animação, tudo acaba antes de 4 s. */
const ATE = 3400

/** Ao lado do vídeo, o desenho espera o texto e termina cedo, para o mapa caber nos mesmos 4 s. */
export const NOS_PAINEIS = { atraso: 500, ate: 2480 }

export const passoDe = (etapas: number, { atraso = 0, ate = ATE }: Pick<Movimento, 'atraso' | 'ate'>) =>
  Math.min(600, Math.floor((ate - atraso) / Math.max(1, etapas)))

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
  /** Quantas vezes já se pediu "Ver de novo". */
  rodada: number
  /** Repetição pedida com o vídeo pausado: anda assim mesmo. */
  livre: boolean
  /** O que o movimento dizia da última vez, para perceber o que mudou. */
  tocando: boolean
  pular: boolean
  salto: number
}

export function useConstrucao(chave: string, etapas: number, { tocando, pular, salto = 0, atraso = 0, ate }: Movimento) {
  const reduzido = useMovimentoReduzido()
  const inteiro = pular || reduzido
  const novo = (): Estado => ({ chave, esperando: !inteiro && atraso > 0, etapa: inteiro ? etapas : 0, direto: inteiro, repeticao: false, rodada: 0, livre: false, tocando, pular, salto })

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
    // Um salto com tudo já no lugar também para as últimas peças, que ainda se moviam.
    if (inteiro && !atual.repeticao && (atual.etapa < etapas || (saltou && !atual.direto))) atual = { ...atual, etapa: etapas, direto: true }
  }
  if (atual !== estado) setEstado(atual)

  const correndo = atual.etapa < etapas && (tocando || atual.livre)
  const vez = `${atual.rodada} ${atual.esperando} ${atual.etapa} ${chave}`
  const total = atual.esperando ? atraso : passoDe(etapas, { atraso, ate })
  /** O que falta da espera em curso: pausar a congela, não a recomeça. */
  const falta = useRef({ vez: '', ms: 0 })

  useEffect(() => {
    if (falta.current.vez !== vez) falta.current = { vez, ms: total }
    if (!correndo) return
    const { ms } = falta.current
    const desde = performance.now()
    const espera = setTimeout(() => setEstado((e) => (e.esperando ? { ...e, esperando: false } : { ...e, etapa: e.etapa + 1 })), ms)
    return () => {
      clearTimeout(espera)
      falta.current.ms = Math.max(0, ms - (performance.now() - desde))
    }
  }, [correndo, vez, total])

  return {
    etapa: atual.etapa,
    direto: atual.direto,
    /** As animações em curso devem congelar. */
    parado: !tocando && !atual.livre,
    reduzido,
    repetir: () => {
      if (!reduzido) setEstado({ ...atual, esperando: false, etapa: 0, direto: false, repeticao: true, rodada: atual.rodada + 1, livre: !tocando })
    },
  }
}
