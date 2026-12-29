// Navegação sem recarregar a página: o endereço do navegador é o estado.
import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

const NAVEGOU = 'hub:navegou'

function assinar(ouvinte: () => void) {
  window.addEventListener('popstate', ouvinte)
  window.addEventListener(NAVEGOU, ouvinte)
  return () => {
    window.removeEventListener('popstate', ouvinte)
    window.removeEventListener(NAVEGOU, ouvinte)
  }
}

export const useEndereco = () => useSyncExternalStore(assinar, () => window.location.pathname + window.location.search)

/** A última tela que não é a preparação nem Conectar IA: para onde se volta ao desistir dali. */
let origem: string | null = null
export const telaDeOrigem = () => origem
export const esquecerOrigem = () => void (origem = null)

export function navegar(endereco: string, { substituir = false } = {}) {
  const de = window.location.pathname + window.location.search
  if (!/^\/(preparar\/|conectar)/.test(de)) origem = de
  const trocar = () => {
    window.history[substituir ? 'replaceState' : 'pushState'](null, '', endereco)
    window.dispatchEvent(new Event(NAVEGOU))
    document.documentElement.scrollTop = 0
  }
  // O cartão do Início voa até a capa da Preparação; sem a API, ou com movimento reduzido, só troca.
  const cartao = window.location.pathname === '/' && endereco.startsWith('/preparar/') ? document.querySelector<HTMLElement>('[data-voo]') : null
  if (!cartao || !document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return trocar()
  cartao.style.viewTransitionName = 'voo'
  document.startViewTransition(() => flushSync(trocar))
}

/** Links do próprio site trocam de tela sem recarregar; os demais seguem o navegador. */
export function interceptarLinks(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
  const link = e.target instanceof Element ? e.target.closest('a[href]') : null
  if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute('download')) return
  const destino = new URL(link.href)
  if (destino.origin !== window.location.origin || destino.hash) return
  e.preventDefault()
  navegar(destino.pathname + destino.search)
}
