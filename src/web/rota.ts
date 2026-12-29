// Navegação sem recarregar a página: o endereço do navegador é o estado.
// Este é o único lugar que troca de tela, inclusive no Voltar.
import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

const NAVEGOU = 'hub:navegou'
const raiz = () => document.documentElement
const aqui = () => window.location.pathname + window.location.search

/** O lugar de cada tela no histórico, para saber o sentido, e a rolagem com que ela ficou. */
type NoHistorico = { hub?: number; y?: number }
const noHistorico = () => (window.history.state ?? {}) as NoHistorico

let indice = typeof window === 'undefined' ? 0 : (noHistorico().hub ?? 0)
/** O endereço da tela à vista. */
let mostrado = ''
/** O endereço já mudou, mas a tela antiga ainda está sendo fotografada: ela continua até a troca. */
let segurando: string | null = null
let emCurso: ViewTransition | null = null
/** Cada troca tem o seu número: a que foi atropelada não mexe em nada. */
let vez = 0
/** A tela nova está sendo montada: um redirecionamento dela entra na mesma transição. */
let montando = false

function assinar(ouvinte: () => void) {
  window.addEventListener(NAVEGOU, ouvinte)
  return () => window.removeEventListener(NAVEGOU, ouvinte)
}

export const useEndereco = () => useSyncExternalStore(assinar, () => segurando ?? aqui())

const avisar = () => window.dispatchEvent(new Event(NAVEGOU))
const caminhoDe = (endereco: string) => endereco.split('?')[0]!.replace(/(?<=.)\/$/, '')
const videoDe = (endereco: string) => /^\/(?:preparar|assistir|revisao)\/([A-Za-z0-9_-]{11})$/.exec(caminhoDe(endereco))?.[1]

/** Uma capa só: nome repetido na página derruba a transição. A do cartão clicado vem antes; fora da vista, nenhuma. */
function capaDe(id: string | undefined): HTMLElement | undefined {
  if (!id) return
  const capas = [...document.querySelectorAll<HTMLElement>(`[data-voo="${id}"]`)].filter((c) => {
    const { top, bottom } = c.getBoundingClientRect()
    return bottom >= 0 && top <= window.innerHeight
  })
  const comFoco = document.activeElement
  return capas.find((c) => comFoco !== document.body && c.parentElement?.contains(comFoco)) ?? capas[0]
}

function limpar() {
  delete raiz().dataset.sentido
  delete raiz().dataset.chegou
  for (const capa of document.querySelectorAll<HTMLElement>('[data-voo]')) capa.style.viewTransitionName = ''
}

/** Mostra a tela do endereço atual, que já mudou. `y`: a rolagem com que ela aparece. */
function mostrar(de: string, sentido: 'ir' | 'voltar', y: number, direto: boolean, redesenhar: (avisar: () => void) => void) {
  const aplicar = (como = redesenhar) => {
    segurando = null
    como(avisar)
    mostrado = aqui()
    raiz().scrollTop = y
  }
  raiz().dataset.navegou = ''
  if (montando) return aplicar()

  const minha = ++vez
  emCurso?.skipTransition()
  emCurso = null
  limpar()
  const mesmaTela = caminhoDe(de) === caminhoDe(aqui())
  if (direto || mesmaTela || !document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return aplicar()

  segurando = de
  raiz().dataset.sentido = sentido
  const video = videoDe(aqui()) ?? videoDe(de)
  const saindo = capaDe(video)
  if (saindo) saindo.style.viewTransitionName = 'voo'
  const transicao = document.startViewTransition(() => {
    if (minha !== vez) return
    montando = true
    try {
      aplicar(flushSync)
    } finally {
      montando = false
    }
    if (saindo) {
      saindo.style.viewTransitionName = ''
      const chegando = capaDe(video)
      if (chegando) chegando.style.viewTransitionName = 'voo'
    }
    raiz().dataset.chegou = ''
  })
  emCurso = transicao
  const fim = () => {
    if (minha !== vez) return
    emCurso = null
    limpar()
  }
  // A transição pulada rejeita `ready`: é o esperado.
  transicao.ready.catch(() => {})
  transicao.finished.then(fim, fim)
}

/** Guarda a rolagem na entrada atual do histórico; de lá ela volta com o Voltar e ao recarregar. */
let espera: ReturnType<typeof setTimeout> | undefined
function guardarRolagem() {
  clearTimeout(espera)
  if (segurando === null) window.history.replaceState({ ...noHistorico(), hub: indice, y: Math.round(raiz().scrollTop) }, '')
}
function aoRolar() {
  clearTimeout(espera)
  espera = setTimeout(guardarRolagem, 100)
}

function aoAndarNoHistorico(e: PopStateEvent) {
  clearTimeout(espera)
  const { hub = indice + 1, y = 0 } = noHistorico()
  const sentido = hub < indice ? 'voltar' : 'ir'
  indice = hub
  mostrar(segurando ?? mostrado, sentido, y, e.hasUAVisualTransition, flushSync)
}

/**
 * Durante a transição o que se vê é uma fotografia, e o navegador entrega o clique à raiz da página.
 * Apertar termina a animação na hora, e o clique segue para o que está embaixo do ponteiro.
 */
let apertouNaFoto = false
function aoApertar(e: Event) {
  apertouNaFoto = emCurso !== null && segurando === null && e.target === raiz()
  if (apertouNaFoto) emCurso?.skipTransition()
}
function aoClicar(e: MouseEvent) {
  if (!apertouNaFoto) return
  apertouNaFoto = false
  if (e.target !== raiz()) return
  const alvo = document.elementFromPoint(e.clientX, e.clientY)
  if (!alvo || alvo === raiz()) return
  e.stopImmediatePropagation()
  alvo.closest<HTMLElement>('a, button, input, select, textarea')?.focus({ preventScroll: true })
  alvo.dispatchEvent(new MouseEvent('click', e))
}

/** Liga o histórico à tela. Devolve o que desliga. */
export function ligarRota() {
  const { hub = 0, y } = noHistorico()
  indice = hub
  mostrado = aqui()
  // O navegador rolaria a tela antiga, antes da troca: quem devolve a rolagem somos nós.
  window.history.scrollRestoration = 'manual'
  if (y) raiz().scrollTop = y
  guardarRolagem()
  window.addEventListener('popstate', aoAndarNoHistorico)
  window.addEventListener('scroll', aoRolar, { passive: true })
  window.addEventListener('pagehide', guardarRolagem)
  window.addEventListener('pointerdown', aoApertar, true)
  window.addEventListener('click', aoClicar, true)
  return () => {
    clearTimeout(espera)
    window.removeEventListener('popstate', aoAndarNoHistorico)
    window.removeEventListener('scroll', aoRolar)
    window.removeEventListener('pagehide', guardarRolagem)
    window.removeEventListener('pointerdown', aoApertar, true)
    window.removeEventListener('click', aoClicar, true)
  }
}

/** A última tela que não é a preparação nem Conectar IA: para onde se volta ao desistir dali. */
let origem: string | null = null
export const telaDeOrigem = () => origem
export const esquecerOrigem = () => void (origem = null)

export function navegar(endereco: string, { substituir = false } = {}) {
  const de = segurando ?? aqui()
  if (!/^\/(preparar\/|conectar)/.test(de)) origem = de
  guardarRolagem()
  if (!substituir) indice++
  window.history[substituir ? 'replaceState' : 'pushState']({ hub: indice }, '', endereco)
  // Sem transição, o React desenha na hora dele: isto pode vir de dentro de um efeito.
  mostrar(de, 'ir', 0, false, (f) => f())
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
