// O marcador da opção ativa: mede onde ela está e deixa o CSS deslizar até lá.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

const ATIVA = '[aria-pressed="true"], [aria-current="page"], [data-alvo]'

/**
 * Grava no recipiente o lugar e o tamanho da opção ativa, em px. `data-marcado` diz se há uma, e se
 * o marcador desliza (a escolha mudou) ou pula (a primeira pintura e as mudanças de tamanho).
 */
export function useMarcador(ref: RefObject<HTMLElement | null>, chave: unknown): void {
  const jaMediu = useRef(false)
  const observador = useRef<ResizeObserver | null>(null)

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const o = new ResizeObserver(() => ref.current && medir(ref.current, 'parado'))
    observador.current = o
    observar(o, ref.current)
    return () => {
      o.disconnect()
      observador.current = null
    }
  }, [ref])

  useLayoutEffect(() => {
    if (!ref.current) return
    medir(ref.current, jaMediu.current ? 'desliza' : 'parado')
    jaMediu.current = true
    if (observador.current) observar(observador.current, ref.current)
  }, [ref, chave])
}

/** Tudo dentro dele também: a fonte que chega depois muda a largura das opções, e no mapa nem a do ramo muda. */
function observar(o: ResizeObserver, recipiente: HTMLElement | null) {
  if (!recipiente) return
  for (const e of [recipiente, ...recipiente.querySelectorAll('*')]) o.observe(e)
}

function medir(recipiente: HTMLElement, modo: 'parado' | 'desliza') {
  const ativa = recipiente.querySelector<HTMLElement>(ATIVA)
  if (!ativa) return void delete recipiente.dataset.marcado
  const medidas = { x: ativa.offsetLeft, y: ativa.offsetTop, l: ativa.offsetWidth, a: ativa.offsetHeight }
  const novas = Object.entries(medidas).filter(([nome, px]) => recipiente.style.getPropertyValue(`--marca-${nome}`) !== `${px}px`)
  // O observador avisa também quando nada mudou: não pode cortar um deslize no meio.
  if (!novas.length && recipiente.dataset.marcado) return
  for (const [nome, px] of novas) recipiente.style.setProperty(`--marca-${nome}`, `${px}px`)
  // Sem marcador antes, não há de onde deslizar.
  recipiente.dataset.marcado = recipiente.dataset.marcado ? modo : 'parado'
}
