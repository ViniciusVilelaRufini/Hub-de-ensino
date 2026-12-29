// Navegação sem recarregar a página: o endereço do navegador é o estado.
// Este é o único lugar que troca de tela, inclusive no Voltar.
import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

const NAVEGOU = 'hub:navegou'
const raiz = () => document.documentElement
const aqui = () => window.location.pathname + window.location.search

/** O lugar de cada tela no histórico, para saber o sentido, e a rolagem com que ela ficou. */
type NoHistorico = { hub?: number; y?: number; sobre?: boolean }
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
/** O que muda junto com a tela. Uma troca atropelada deixa o seu para a seguinte: cancelar sempre vale. */
let junto: (() => void)[] = []

function assinar(ouvinte: () => void) {
  window.addEventListener(NAVEGOU, ouvinte)
  return () => window.removeEventListener(NAVEGOU, ouvinte)
}

export const useEndereco = () => useSyncExternalStore(assinar, () => segurando ?? aqui())

function avisar() {
  const mudancas = junto
  junto = []
  mudancas.forEach((m) => m())
  window.dispatchEvent(new Event(NAVEGOU))
}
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

/** Nada passa por cima do player do YouTube: a capa só voa para Assistir, e só enquanto ele não apareceu. */
const temPlayer = (endereco: string) => caminhoDe(endereco).startsWith('/assistir/')
const playerAoLado = (capa: HTMLElement) => capa.parentElement?.querySelector('iframe') != null
function aoCarregar(e: Event) {
  if (e.target instanceof HTMLIFrameElement && document.querySelector<HTMLElement>('[data-voo][style*="voo"]')?.parentElement?.contains(e.target)) emCurso?.skipTransition()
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
    rolarAte(y)
  }
  largarAlvo()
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
  const saindo = temPlayer(de) ? undefined : capaDe(video)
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
      if (chegando && !playerAoLado(chegando)) chegando.style.viewTransitionName = 'voo'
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

/** Quanto se espera uma tela que busca o conteúdo ao abrir. */
const ESPERA_DA_ROLAGEM = 5000
/** A rolagem que a página ainda não alcança, por estar curta. */
let alvo: number | null = null
let largarAlvo = () => {}
/** Quem mexeu na página antes de ela alcançar o alvo não é puxado, mas sair dali sem rolar não o perde. */
let deixado: { y: number; onde: number } | null = null
function rolarAte(y: number) {
  largarAlvo()
  deixado = null
  const tentar = () => {
    raiz().scrollTop = y
    // O navegador arredonda a rolagem.
    if (raiz().scrollTop >= y - 1) largarAlvo()
  }
  alvo = y
  const gestos = new AbortController()
  const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(tentar)
  const prazo = setTimeout(() => largarAlvo(), ESPERA_DA_ROLAGEM)
  largarAlvo = () => {
    alvo = null
    gestos.abort()
    observador?.disconnect()
    clearTimeout(prazo)
    largarAlvo = () => {}
  }
  const deixar = () => {
    const este = (deixado = { y, onde: raiz().scrollTop })
    largarAlvo()
    // Parada ali por mais tempo, a pessoa ficou onde está.
    setTimeout(() => {
      if (deixado === este) deixado = null
    }, ESPERA_DA_ROLAGEM)
  }
  // Quem começou a usar a tela não é puxado.
  for (const gesto of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
    window.addEventListener(gesto, deixar, { capture: true, passive: true, signal: gestos.signal })
  tentar()
  if (alvo !== null) observador?.observe(document.body)
}

/** A última rolagem de cada tela do histórico: ao voltar, já não dá para gravar na entrada de onde se sai. */
const ultimas = new Map<number, number>()
const rolagem = () => alvo ?? (deixado?.onde === raiz().scrollTop ? deixado.y : Math.round(raiz().scrollTop))

/** Guarda a rolagem na entrada atual do histórico; de lá ela volta com o Voltar e ao recarregar. */
let espera: ReturnType<typeof setTimeout> | undefined
function guardarRolagem() {
  clearTimeout(espera)
  if (segurando !== null) return
  ultimas.set(indice, rolagem())
  window.history.replaceState({ ...noHistorico(), hub: indice, y: rolagem() }, '')
}
function aoRolar() {
  clearTimeout(espera)
  if (alvo !== null) return
  espera = setTimeout(guardarRolagem, 100)
}

/** O que fazer quando o `fechar` em andamento terminar. */
let fechando: (() => void) | null = null

function aoAndarNoHistorico(e: PopStateEvent) {
  clearTimeout(espera)
  if (segurando === null) ultimas.set(indice, rolagem())
  const { hub = indice + 1, y = 0 } = noHistorico()
  const sentido = hub < indice ? 'voltar' : 'ir'
  indice = hub
  const depois = fechando
  fechando = null
  mostrar(segurando ?? mostrado, sentido, ultimas.get(hub) ?? y, e.hasUAVisualTransition, flushSync)
  depois?.()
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
  // O segundo clique de um clique duplo era para a tela que saiu: na nova, ele poderia pagar uma aula.
  if (e.detail > 1) return e.stopImmediatePropagation()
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
  if (y) rolarAte(y)
  guardarRolagem()
  window.addEventListener('popstate', aoAndarNoHistorico)
  window.addEventListener('scroll', aoRolar, { passive: true })
  window.addEventListener('pagehide', guardarRolagem)
  window.addEventListener('pointerdown', aoApertar, true)
  window.addEventListener('click', aoClicar, true)
  // `load` não sobe até a janela: só na captura.
  document.addEventListener('load', aoCarregar, true)
  return () => {
    clearTimeout(espera)
    window.removeEventListener('popstate', aoAndarNoHistorico)
    window.removeEventListener('scroll', aoRolar)
    window.removeEventListener('pagehide', guardarRolagem)
    window.removeEventListener('pointerdown', aoApertar, true)
    window.removeEventListener('click', aoClicar, true)
    document.removeEventListener('load', aoCarregar, true)
    largarAlvo()
  }
}

/** A última tela que não é a preparação nem Conectar IA: para onde se volta ao desistir dali. */
let origem: string | null = null
export const telaDeOrigem = () => origem
export const esquecerOrigem = () => void (origem = null)

/**
 * `junto`: o estado que muda com a tela. Mudado antes de navegar, ele redesenharia a tela que sai, que
 * fica à vista até a troca. Roda sempre, mesmo que outra navegação atropele esta.
 * `sobre`: abre por cima da tela atual, na mesma tela; quem fecha é o `fechar`.
 */
export function navegar(
  endereco: string,
  { substituir = false, sobre = false, junto: mudanca }: { substituir?: boolean; sobre?: boolean; junto?: () => void } = {},
) {
  const de = segurando ?? aqui()
  if (!/^\/(preparar\/|conectar)/.test(de)) origem = de
  guardarRolagem()
  if (!substituir) indice++
  ultimas.delete(indice)
  if (mudanca) junto.push(mudanca)
  window.history[substituir ? 'replaceState' : 'pushState']({ hub: indice, ...(sobre && { sobre }) }, '', endereco)
  // Sem transição, o React desenha na hora dele: isto pode vir de dentro de um efeito.
  mostrar(de, 'ir', 0, false, (f) => f())
}

/**
 * Fecha o que se abriu com `sobre`: volta no histórico, para abrir e fechar não empilhar entradas.
 * Aberto direto pelo endereço, voltar sairia do site: troca o endereço. `depois` roda com a tela já desenhada.
 */
export function fechar(endereco: string, depois: () => void = () => {}) {
  if (fechando) return
  if (noHistorico().sobre) {
    fechando = depois
    return window.history.back()
  }
  const de = aqui()
  guardarRolagem()
  ultimas.delete(indice)
  window.history.replaceState({ hub: indice }, '', endereco)
  mostrar(de, 'voltar', 0, false, flushSync)
  depois()
}

/** Sem tecla que abra em outra aba ou janela. */
export const cliqueSimples = (e: Pick<MouseEvent, 'button' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>) =>
  e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey

/** Links do próprio site trocam de tela sem recarregar; os demais seguem o navegador. */
export function interceptarLinks(e: MouseEvent) {
  if (e.defaultPrevented || !cliqueSimples(e)) return
  const link = e.target instanceof Element ? e.target.closest('a[href]') : null
  if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute('download')) return
  const destino = new URL(link.href)
  if (destino.origin !== window.location.origin || destino.hash) return
  e.preventDefault()
  navegar(destino.pathname + destino.search)
}
