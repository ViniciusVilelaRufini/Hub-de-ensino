// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const A = 'abcdefghijk'
const B = 'bbbbbbbbbbb'
const raiz = document.documentElement
type Troca = { trocar: () => void; terminar: () => void; pular: ReturnType<typeof vi.fn> }

/** Como no navegador: a troca roda depois, mesmo na transição pulada, e a pulada rejeita `ready`. */
let trocas: Troca[] = []
const iniciar = vi.fn((trocar: () => void) => {
  let falhar!: (e: Error) => void
  let terminar!: () => void
  const ready = new Promise<void>((_, nao) => (falhar = nao))
  const finished = new Promise<void>((ok) => (terminar = ok))
  const pular = vi.fn(() => falhar(new DOMException('pulada', 'AbortError')))
  trocas.push({ trocar, terminar, pular })
  return { ready, finished, updateCallbackDone: Promise.resolve(), skipTransition: pular }
})
const movimento = (reduzido: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: reduzido }))
const capas = () => [...document.querySelectorAll<HTMLElement>('[data-voo]')].map((c) => c.style.viewTransitionName)
const onde = () => window.location.pathname + window.location.search
const popstate = (state: unknown, endereco: string, extra = {}) => {
  // O navegador já trocou o endereço quando avisa.
  window.history.replaceState(state, '', endereco)
  window.dispatchEvent(Object.assign(new PopStateEvent('popstate', { state }), extra))
}

let rota: typeof import('./rota')
let desligar: () => void
async function abrirSite() {
  vi.resetModules()
  rota = await import('./rota')
  desligar = rota.ligarRota()
}
beforeEach(async () => {
  window.history.replaceState(null, '', '/')
  document.body.innerHTML = ''
  raiz.scrollTop = 0
  trocas = []
  iniciar.mockClear()
  Object.assign(document, { startViewTransition: iniciar })
  movimento(false)
  await abrirSite()
})
afterEach(() => {
  desligar()
  for (const n of Object.keys(raiz.dataset)) delete raiz.dataset[n]
  delete (document as { startViewTransition?: unknown }).startViewTransition
  vi.unstubAllGlobals()
})

describe('troca de telas', () => {
  it('ir para outra tela faz uma transição, com o sentido e o índice', async () => {
    rota.navegar('/biblioteca')
    expect(iniciar).toHaveBeenCalledTimes(1)
    expect(raiz.dataset.sentido).toBe('ir')
    expect(window.history.state.hub).toBe(1)
    trocas[0]!.trocar()
    expect(onde()).toBe('/biblioteca')
    trocas[0]!.terminar()
    await vi.waitFor(() => expect(raiz.dataset.sentido).toBeUndefined())
  })

  it('voltar inverte o sentido; avançar não', () => {
    rota.navegar('/biblioteca')
    trocas[0]!.trocar()
    popstate({ hub: 0 }, '/')
    expect(iniciar).toHaveBeenCalledTimes(2)
    expect(raiz.dataset.sentido).toBe('voltar')
    trocas[1]!.trocar()
    popstate({ hub: 1 }, '/biblioteca')
    expect(raiz.dataset.sentido).toBe('ir')
  })

  it('voltar devolve a rolagem que a tela tinha; ir começa do alto', () => {
    raiz.scrollTop = 640
    rota.navegar('/biblioteca')
    trocas[0]!.trocar()
    expect(raiz.scrollTop).toBe(0)
    popstate({ hub: 0, y: 640 }, '/')
    trocas[1]!.trocar()
    expect(raiz.scrollTop).toBe(640)
  })

  it('a rolagem fica no registro da tela que sai', () => {
    const gravar = vi.spyOn(window.history, 'replaceState')
    raiz.scrollTop = 640
    rota.navegar('/biblioteca')
    expect(gravar).toHaveBeenCalledWith(expect.objectContaining({ hub: 0, y: 640 }), '')
    gravar.mockRestore()
  })

  it('o índice continua de onde estava depois de recarregar', async () => {
    rota.navegar('/biblioteca')
    rota.navegar('/hoje')
    desligar()
    await abrirSite()
    rota.navegar('/conectar')
    expect(window.history.state.hub).toBe(3)
  })

  it('recarregar devolve a rolagem guardada', async () => {
    desligar()
    window.history.replaceState({ hub: 2, y: 500 }, '', '/biblioteca')
    await abrirSite()
    expect(raiz.scrollTop).toBe(500)
  })

  it('substituir não muda o índice', () => {
    rota.navegar('/biblioteca')
    rota.navegar('/hoje', { substituir: true })
    expect(window.history.state.hub).toBe(1)
  })

  it('mudar só a consulta não faz transição', () => {
    window.history.replaceState(null, '', '/pesquisar?q=a')
    rota.navegar('/pesquisar?q=b')
    expect(iniciar).not.toHaveBeenCalled()
    expect(onde()).toBe('/pesquisar?q=b')
  })

  it('com movimento reduzido, troca direto', () => {
    movimento(true)
    rota.navegar(`/preparar/${A}`)
    expect(iniciar).not.toHaveBeenCalled()
    expect(onde()).toBe(`/preparar/${A}`)
  })

  it('sem a API, troca direto', () => {
    delete (document as { startViewTransition?: unknown }).startViewTransition
    rota.navegar(`/preparar/${A}`)
    expect(onde()).toBe(`/preparar/${A}`)
  })

  it('quando o navegador já animou o Voltar, troca direto', () => {
    rota.navegar('/biblioteca')
    trocas[0]!.trocar()
    popstate({ hub: 0 }, '/', { hasUAVisualTransition: true })
    expect(iniciar).toHaveBeenCalledTimes(1)
  })

  it('navegar durante uma troca pula a anterior e fica na segunda', async () => {
    const rejeitadas = vi.fn()
    process.on('unhandledRejection', rejeitadas)
    const avisos = vi.fn()
    window.addEventListener('hub:navegou', avisos)
    rota.navegar('/biblioteca')
    rota.navegar('/hoje')
    expect(trocas[0]!.pular).toHaveBeenCalledTimes(1)
    trocas[0]!.trocar()
    // A pulada não troca nada: a segunda sai da tela que estava à vista.
    expect(avisos).not.toHaveBeenCalled()
    trocas[1]!.trocar()
    expect(avisos).toHaveBeenCalledTimes(1)
    expect(onde()).toBe('/hoje')
    trocas[0]!.terminar()
    await new Promise((r) => setTimeout(r, 10))
    expect(raiz.dataset.sentido).toBe('ir')
    expect(rejeitadas).not.toHaveBeenCalled()
    process.off('unhandledRejection', rejeitadas)
    window.removeEventListener('hub:navegou', avisos)
  })

  it('o clique dado no meio da animação chega ao que está embaixo do ponteiro', () => {
    document.body.innerHTML = '<a href="/hoje">Hoje</a>'
    const link = document.querySelector('a')!
    const clicou = vi.fn((e: Event) => e.preventDefault())
    link.addEventListener('click', clicou)
    Object.assign(document, { elementFromPoint: () => link })
    rota.navegar('/biblioteca')
    trocas[0]!.trocar()
    // Durante a transição, o navegador entrega tudo à raiz.
    raiz.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
    expect(trocas[0]!.pular).toHaveBeenCalledTimes(1)
    raiz.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(clicou).toHaveBeenCalledTimes(1)
    raiz.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(clicou).toHaveBeenCalledTimes(1)
    delete (document as { elementFromPoint?: unknown }).elementFromPoint
  })

  it('redirecionar durante a troca aproveita a mesma transição', () => {
    const redirecionar = () => {
      window.removeEventListener('hub:navegou', redirecionar)
      rota.navegar(`/assistir/${A}`, { substituir: true })
    }
    window.addEventListener('hub:navegou', redirecionar)
    rota.navegar(`/preparar/${A}`)
    trocas[0]!.trocar()
    expect(iniciar).toHaveBeenCalledTimes(1)
    expect(trocas[0]!.pular).not.toHaveBeenCalled()
    expect(onde()).toBe(`/assistir/${A}`)
  })
})

describe('a capa que voa', () => {
  it('só a do vídeo de destino, e uma só quando ele aparece duas vezes', async () => {
    document.body.innerHTML = `<img data-voo="${B}"><img data-voo="${A}"><img data-voo="${A}">`
    rota.navegar(`/preparar/${A}`)
    expect(capas()).toEqual(['', 'voo', ''])
    const mostrar = () => (document.body.innerHTML = `<div data-voo="${A}"></div>`)
    window.addEventListener('hub:navegou', mostrar, { once: true })
    trocas[0]!.trocar()
    expect(capas()).toEqual(['voo'])
    trocas[0]!.terminar()
    await vi.waitFor(() => expect(capas()).toEqual(['']))
  })

  it('na volta, é a do vídeo de onde se sai', () => {
    window.history.replaceState(null, '', `/revisao/${A}`)
    document.body.innerHTML = `<img data-voo="${A}">`
    rota.navegar('/biblioteca')
    expect(capas()).toEqual(['voo'])
  })

  it('sem capa na tela que sai, a que chega não ganha nome', () => {
    document.body.innerHTML = `<img data-voo="${B}">`
    rota.navegar(`/preparar/${A}`)
    window.addEventListener('hub:navegou', () => (document.body.innerHTML = `<div data-voo="${A}"></div>`), { once: true })
    trocas[0]!.trocar()
    expect(capas()).toEqual([''])
  })
})
