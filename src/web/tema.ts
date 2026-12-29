// Claro, escuro ou o do sistema. O tema resolvido vai em <html data-tema>; o mesmo cálculo está no
// script curto do index.html, que roda antes da primeira pintura.
import { useSyncExternalStore } from 'react'

export type EscolhaDeTema = 'sistema' | 'claro' | 'escuro'
export const CHAVE_DO_TEMA = 'hub:tema'
/** A cor da barra do navegador: a mesma do fundo de cada tema. */
const FUNDO = { claro: '#f5f3ee', escuro: '#1b1a18' }

/** A escolha que o navegador não quis guardar: vale enquanto a aba estiver aberta. */
let daAba: EscolhaDeTema | null = null
export const esquecerTema = () => void (daAba = null)
const ouvintes = new Set<() => void>()

export function lerTema(): EscolhaDeTema {
  if (daAba) return daAba
  try {
    const guardado = localStorage.getItem(CHAVE_DO_TEMA)
    return guardado === 'claro' || guardado === 'escuro' ? guardado : 'sistema'
  } catch {
    return 'sistema'
  }
}

const sistema = () => window.matchMedia?.('(prefers-color-scheme: dark)')

function aplicar() {
  const escolha = lerTema()
  const tema = escolha === 'sistema' ? (sistema()?.matches ? 'escuro' : 'claro') : escolha
  document.documentElement.dataset.tema = tema
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', FUNDO[tema])
  ouvintes.forEach((o) => o())
}

export function escolherTema(escolha: EscolhaDeTema) {
  try {
    localStorage.setItem(CHAVE_DO_TEMA, escolha)
    daAba = null
  } catch {
    daAba = escolha
  }
  aplicar()
}

/** Segue o sistema e as outras abas (e a janela dos painéis). Devolve como parar. */
export function acompanharTema(): () => void {
  const doSistema = sistema()
  const deOutraAba = (e: StorageEvent) => (e.key === null || e.key === CHAVE_DO_TEMA) && aplicar()
  doSistema?.addEventListener('change', aplicar)
  window.addEventListener('storage', deOutraAba)
  aplicar()
  return () => {
    doSistema?.removeEventListener('change', aplicar)
    window.removeEventListener('storage', deOutraAba)
  }
}

const assinar = (o: () => void) => {
  ouvintes.add(o)
  return () => void ouvintes.delete(o)
}
export const useTema = () => useSyncExternalStore(assinar, lerTema)
