// @vitest-environment jsdom
// O site inteiro com uma transição que, como no navegador, só troca a tela um pouco depois.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParada } from '../shared/exemplos'
import { App } from './App'
import { comCalma } from './cliqueCalmo'
import { guardados } from './guardados'
import { cancelar, esquecerTranscricoes, lerPreparo } from './preparo'
import { navegar } from './rota'

const ID = 'tttttttttt1'
const legenda = { videoId: ID, titulo: 'Vídeo', duracao: 522, idioma: 'pt', temTempos: true, falas: [{ inicio: 1, texto: 'oi' }] }
const json = (d: unknown) => new Response(JSON.stringify(d))
const linhas = (...l: object[]) => new Response(l.map((x) => JSON.stringify(x)).join('\n') + '\n')
let aula: () => unknown
let doYoutube: () => unknown
/** Tudo o que chegou a aparecer: os títulos, os endereços e o aviso de geração. */
let vistos: string[]
let olho: MutationObserver

beforeEach(() => {
  localStorage.clear()
  vistos = []
  aula = () => new Promise(() => {})
  doYoutube = () => json({ ok: true, valor: legenda })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('fetch', async (caminho: string) => {
    if (caminho === '/api/conexoes') return json([{ provedor: 'claude', modo: 'chave', final: 'AAAA', ativa: true }])
    if (caminho === '/api/legenda') return doYoutube()
    if (caminho === '/api/aula') return aula()
    return json({ ok: false, erro: 'nada' })
  })
  Object.assign(document, {
    startViewTransition: (trocar: () => void) => {
      const pronta = new Promise<void>((ok) => setTimeout(() => (act(trocar), ok()), 20))
      return { ready: Promise.resolve(), finished: pronta, updateCallbackDone: pronta, skipTransition() {} }
    },
  })
  olho = new MutationObserver(() => {
    const visto = [document.querySelector('h1')?.textContent ?? 'sem título', document.querySelector('.aviso-de-geracao') ? 'aviso' : ''].filter(Boolean).join(' + ')
    if (vistos.at(-1) !== visto) vistos.push(visto)
  })
  olho.observe(document.body, { childList: true, subtree: true, characterData: true })
})
afterEach(() => {
  olho.disconnect()
  cleanup()
  cancelar()
  esquecerTranscricoes()
  delete (document as { startViewTransition?: unknown }).startViewTransition
  vi.unstubAllGlobals()
})

const guardar = () =>
  guardados.salvar({
    legenda, aula: aulaParada, nivel: 'curioso', momento: 'ao-vivo', parouEm: 0, terminou: false, respostas: {}, momentos: [],
    provedor: 'claude', atualizadoEm: '2026-12-28T10:00:00.000Z',
  })
const titulo = (nome: RegExp) => screen.findByRole('heading', { level: 1, name: nome })
async function ir(endereco: string) {
  act(() => navegar(endereco))
}
/** Dá tempo para um redirecionamento errado acontecer. */
const assentar = () => act(() => new Promise((r) => setTimeout(r, 80)))
function abrir(endereco: string) {
  window.history.replaceState(null, '', endereco)
  render(<App />)
}

describe('mudar o estado e trocar de tela são uma coisa só', () => {
  it.each(['Cancelar', 'Sair e cancelar'])('"%s", com aula guardada, volta sem passar por outra tela', async (nome) => {
    guardar()
    abrir('/biblioteca')
    await ir(`/preparar/${ID}?refazer=1`)
    await titulo(/Refazer/)
    comCalma(() => fireEvent.click(screen.getByRole('button', { name: 'Refazer a aula' })))
    await titulo(/Preparando/)
    vistos = []
    if (nome === 'Sair e cancelar') fireEvent.click(screen.getByRole('link', { name: 'Trocar de vídeo' }))
    fireEvent.click(screen.getByRole('button', { name: nome }))
    await assentar()
    expect(window.location.pathname).toBe(nome === 'Cancelar' ? '/biblioteca' : '/')
    expect(lerPreparo()).toBeNull()
    expect(vistos.filter((v) => !/Preparando/.test(v))).toEqual([nome === 'Cancelar' ? 'Minha biblioteca' : expect.stringMatching(/quer aprender/)])
  })

  it('cancelar uma aula nova não mostra "Preparar a aula" no caminho', async () => {
    abrir('/biblioteca')
    await ir(`/preparar/${ID}`)
    await titulo(/Preparar/)
    comCalma(() => fireEvent.click(screen.getByRole('button', { name: 'Preparar a aula' })))
    await titulo(/Preparando/)
    vistos = []
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await assentar()
    expect(vistos).toEqual(['Minha biblioteca'])
  })

  it('o cancelamento vale mesmo se outra navegação atropela a troca', async () => {
    abrir('/biblioteca')
    await ir(`/preparar/${ID}`)
    await titulo(/Preparar/)
    comCalma(() => fireEvent.click(screen.getByRole('button', { name: 'Preparar a aula' })))
    await titulo(/Preparando/)
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await ir('/hoje')
    await assentar()
    expect(window.location.pathname).toBe('/hoje')
    expect(lerPreparo()).toBeNull()
  })

  it('começar do início não prepara nada se a pessoa sai antes da troca', async () => {
    abrir('/')
    fireEvent.change(screen.getByRole('textbox', { name: /quer aprender/ }), { target: { value: `https://youtu.be/${ID}` } })
    comCalma(() => fireEvent.click(screen.getByRole('button', { name: 'Começar' })))
    await waitFor(() => expect(window.location.pathname).toBe(`/preparar/${ID}`))
    await ir('/hoje')
    await assentar()
    expect(window.location.pathname).toBe('/hoje')
    expect(lerPreparo()).toBeNull()
  })

  it('vídeo recusado não deixa a tela vazia antes de voltar ao início', async () => {
    doYoutube = () => json({ ok: false, erro: 'video-bloqueado' })
    abrir('/')
    fireEvent.change(screen.getByRole('textbox', { name: /quer aprender/ }), { target: { value: `https://youtu.be/${ID}` } })
    comCalma(() => fireEvent.click(screen.getByRole('button', { name: 'Começar' })))
    await screen.findByText('Este vídeo só pode ser visto no próprio YouTube.')
    expect(vistos).not.toContain('sem título')
  })

  it('"Abrir a aula" leva o aviso junto com a tela', async () => {
    let acabar!: () => void
    aula = () => new Promise((ok) => (acabar = () => ok(linhas({ aula: aulaParada, uso: { entrada: 1, saida: 1 }, custo: 0.1 }))))
    abrir('/')
    fireEvent.change(screen.getByRole('textbox', { name: /quer aprender/ }), { target: { value: `https://youtu.be/${ID}` } })
    comCalma(() => fireEvent.click(screen.getByRole('button', { name: 'Começar' })))
    await titulo(/Preparando/)
    await waitFor(() => expect(acabar).toBeTruthy())
    await ir('/biblioteca')
    await titulo(/biblioteca/)
    await act(async () => acabar())
    await screen.findByText('A aula ficou pronta.')
    vistos = []
    fireEvent.click(screen.getByRole('link', { name: 'Abrir a aula' }))
    await assentar()
    expect(window.location.pathname).toBe(`/assistir/${ID}`)
    expect(vistos).toEqual(['Vídeo'])
    expect(lerPreparo()).toBeNull()
  })
})
