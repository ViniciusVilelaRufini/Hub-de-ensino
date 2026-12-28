// Navegação sem recarregar a página: o endereço do navegador é o estado.
import { useSyncExternalStore } from 'react'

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

export function navegar(endereco: string, { substituir = false } = {}) {
  window.history[substituir ? 'replaceState' : 'pushState'](null, '', endereco)
  window.dispatchEvent(new Event(NAVEGOU))
  document.documentElement.scrollTop = 0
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
