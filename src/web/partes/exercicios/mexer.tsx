// O que os exercícios têm em comum: arrastar, encaixar com um voo curto e riscar com a caneta.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { useMovimentoReduzido } from '../construcao'

export type Conferido = 'certo' | 'errado' | null
/** O que vai acontecer ao conferir. Nulo enquanto falta alguma peça. */
export type Veredito = { certo: boolean; /** A resposta certa, para o leitor de tela. */ resposta: string; /** Onde a aula fala disso. */ cenaId: string } | null
export type PropsDeExercicio<E> = { exercicio: E; conferido: Conferido; aoMudar: (veredito: Veredito) => void }

/** Quanto o balanço dura antes de a resposta certa aparecer. */
const BALANCO_MS = 450

/** Errou: as peças balançam primeiro e só então vão para o lugar certo. */
export function useMostrarResposta(conferido: Conferido): boolean {
  const reduzido = useMovimentoReduzido()
  const [passou, setPassou] = useState(false)
  useEffect(() => {
    if (conferido !== 'errado') return
    const espera = setTimeout(() => setPassou(true), BALANCO_MS)
    return () => clearTimeout(espera)
  }, [conferido])
  return conferido === 'errado' && (passou || reduzido)
}

const pecasDe = (raiz: HTMLElement | null) => [...(raiz?.querySelectorAll<HTMLElement>('[data-id]') ?? [])]

/**
 * As peças voam de onde estavam para o lugar novo. `fotografar` é chamado logo antes da mudança; o
 * foco acompanha a peça, mesmo quando ela troca de grupo.
 */
export function useVoo(raiz: RefObject<HTMLElement | null>) {
  const reduzido = useMovimentoReduzido()
  const foto = useRef<{ onde: Map<string, DOMRect>; foco: string | undefined } | null>(null)
  useLayoutEffect(() => {
    const antes = foto.current
    foto.current = null
    if (!antes) return
    for (const el of pecasDe(raiz.current)) {
      if (el.dataset.id === antes.foco && document.activeElement !== el) el.focus({ preventScroll: true })
      const de = antes.onde.get(el.dataset.id!)
      if (!de || reduzido) continue
      const para = el.getBoundingClientRect()
      const [dx, dy] = [de.left - para.left, de.top - para.top]
      if (dx || dy) el.animate?.([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' })
    }
  })
  return () => {
    const ativo = document.activeElement
    foto.current = {
      onde: new Map(pecasDe(raiz.current).map((el) => [el.dataset.id!, el.getBoundingClientRect()])),
      foco: ativo instanceof HTMLElement && raiz.current?.contains(ativo) ? ativo.dataset.id : undefined,
    }
  }
}

export type Arraste = { id: string; dx: number; dy: number; /** O ponteiro, na janela. */ x: number; y: number }

/** Menos que isto é um toque com a mão tremendo. */
const FOLGA = 6
const BEIRADA = 70

/** Arrastar com mouse, dedo ou caneta. Um toque sem andar continua sendo um clique. */
export function useArrasto(ativo: boolean, acoes: { pegou?: (id: string) => void; moveu?: (a: Arraste) => void; soltou: (a: Arraste) => void; /** O gesto foi interrompido: desfazer as marcas. */ cancelou?: () => void }) {
  const [arraste, setArraste] = useState<Arraste | null>(null)
  const inicio = useRef<{ id: string; ponteiro: number; tipo: string; x: number; y: number; rolagem: number; andou: boolean } | null>(null)
  const engolirClique = useRef(false)

  const medir = (e: PointerEvent): Arraste => {
    const { id, x, y, rolagem } = inicio.current!
    return { id, dx: e.clientX - x, dy: e.clientY - y + window.scrollY - rolagem, x: e.clientX, y: e.clientY }
  }
  const fim = (e: PointerEvent, valeu: boolean) => {
    // Outro dedo na tela não solta a peça deste.
    if (inicio.current?.ponteiro !== e.pointerId) return
    const andou = inicio.current?.andou
    if (andou) {
      const a = medir(e)
      // O clique que o navegador manda depois de soltar não é um toque.
      engolirClique.current = true
      setTimeout(() => (engolirClique.current = false))
      // Conferir com a peça na mão também interrompe.
      if (valeu && ativo) acoes.soltou(a)
      else acoes.cancelou?.()
    }
    inicio.current = null
    setArraste(null)
  }
  const ligar = (id: string) => ({
    onPointerDown: (e: PointerEvent) => {
      if (!ativo || !e.isPrimary || e.button !== 0) return
      if (inicio.current && inicio.current.tipo !== e.pointerType) return
      // Onde há riscos para pegar, o dedo no resto da peça rola a página.
      if (e.pointerType === 'touch' && e.currentTarget.querySelector('.pega') && !(e.target as Element).closest('.pega')) return
      inicio.current = { id, ponteiro: e.pointerId, tipo: e.pointerType, x: e.clientX, y: e.clientY, rolagem: window.scrollY, andou: false }
      // Já aqui: num gesto rápido, o primeiro movimento cai fora da peça.
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    onPointerMove: (e: PointerEvent) => {
      const i = inicio.current
      if (!ativo || !i || i.id !== id || i.ponteiro !== e.pointerId) return
      if (!i.andou) {
        if (Math.hypot(e.clientX - i.x, e.clientY - i.y) < FOLGA) return
        i.andou = true
        acoes.pegou?.(id)
      }
      if (e.clientY < BEIRADA) window.scrollBy(0, -10)
      else if (e.clientY > window.innerHeight - BEIRADA) window.scrollBy(0, 10)
      const a = medir(e)
      setArraste(a)
      acoes.moveu?.(a)
    },
    onPointerUp: (e: PointerEvent) => fim(e, true),
    onPointerCancel: (e: PointerEvent) => fim(e, false),
    // Depois de soltar, este também chega; aí já não há gesto para interromper.
    onLostPointerCapture: (e: PointerEvent) => fim(e, false),
    onClickCapture: (e: { stopPropagation(): void }) => {
      if (engolirClique.current) e.stopPropagation()
    },
  })
  return { arraste: ativo ? arraste : null, ligar }
}

/** -1, 1 ou 0: para onde a seta aponta numa sequência. */
export const seta = (e: KeyboardEvent) =>
  e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : 0

/** Passa o foco para a peça vizinha. */
export function focarVizinha(raiz: HTMLElement | null, passo: number) {
  const pecas = pecasDe(raiz)
  const i = pecas.indexOf(document.activeElement as HTMLElement)
  pecas[(i + passo + pecas.length) % pecas.length]?.focus()
}

/** Caminhos medidos na tela, refeitos quando algo muda de tamanho. `medir` recebe a caixa da raiz. */
export function useMedidos(raiz: RefObject<HTMLElement | null>, medir: (raiz: HTMLElement, caixa: DOMRect) => string[], quando: unknown[]): string[] {
  const [caminhos, setCaminhos] = useState<string[]>([])
  const atual = useRef(medir)
  atual.current = medir
  const refazer = useRef(() => {
    const el = raiz.current
    if (!el) return
    const novos = atual.current(el, el.getBoundingClientRect())
    setCaminhos((antes) => (antes.join() === novos.join() ? antes : novos))
  })
  useLayoutEffect(() => refazer.current(), quando)
  useEffect(() => {
    if (!raiz.current || typeof ResizeObserver === 'undefined') return
    const olho = new ResizeObserver(() => refazer.current())
    olho.observe(raiz.current)
    return () => olho.disconnect()
  }, [raiz])
  return caminhos
}

/** O traço de caneta por cima das peças; nunca recebe o toque. */
export function Caneta({ caminhos, className = '' }: { caminhos: string[]; className?: string }) {
  return (
    <svg className={`caneta ${className}`} aria-hidden="true">
      {caminhos.map((d, i) => d && <path key={i} pathLength={1} d={d} />)}
    </svg>
  )
}
