// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaPronta, videoPronto } from '../shared/aulaPronta'
import { App } from './App'
import { acompanharTema, escolherTema, esquecerTema, lerTema } from './tema'

let escuroNoSistema = false
let ouvintes: (() => void)[] = []
const mudarSistema = (escuro: boolean) => {
  escuroNoSistema = escuro
  ouvintes.forEach((o) => o())
}
const html = () => document.documentElement
const corDoNavegador = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content')
let parar: () => void = () => {}

beforeEach(() => {
  localStorage.clear()
  escuroNoSistema = false
  ouvintes = []
  html().removeAttribute('data-tema')
  document.head.innerHTML = '<meta name="theme-color" content="#f5f3ee">'
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return escuroNoSistema
    },
    addEventListener: (_: string, o: () => void) => ouvintes.push(o),
    removeEventListener: (_: string, o: () => void) => (ouvintes = ouvintes.filter((x) => x !== o)),
  }))
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  esquecerTema()
})
afterEach(() => {
  parar()
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('o tema', () => {
  it('começa em Sistema e acompanha a mudança do sistema na hora', () => {
    parar = acompanharTema()
    expect([lerTema(), html().dataset.tema, corDoNavegador()]).toEqual(['sistema', 'claro', '#f5f3ee'])
    mudarSistema(true)
    expect([html().dataset.tema, corDoNavegador()]).toEqual(['escuro', '#1b1a18'])
  })

  it('a escolha vale mais que o sistema e fica guardada', () => {
    parar = acompanharTema()
    escolherTema('escuro')
    expect([localStorage.getItem('hub:tema'), html().dataset.tema]).toEqual(['escuro', 'escuro'])
    escolherTema('claro')
    mudarSistema(true)
    expect(html().dataset.tema).toBe('claro')
  })

  it('outra aba mudou: esta acompanha', () => {
    parar = acompanharTema()
    localStorage.setItem('hub:tema', 'escuro')
    window.dispatchEvent(new StorageEvent('storage', { key: 'hub:tema' }))
    expect(html().dataset.tema).toBe('escuro')
  })

  it('valor estranho ou armazenamento que falha é Sistema; a escolha ainda vale nesta aba', () => {
    localStorage.setItem('hub:tema', 'roxo')
    expect(lerTema()).toBe('sistema')
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    parar = acompanharTema()
    expect([lerTema(), html().dataset.tema]).toEqual(['sistema', 'claro'])
    escolherTema('escuro')
    expect([lerTema(), html().dataset.tema]).toEqual(['escuro', 'escuro'])
  })
})

describe('antes da primeira pintura', () => {
  const pagina = readFileSync(join(process.cwd(), 'index.html'), 'utf8')
  const roteiro = /<script>([\s\S]*?)<\/script>/.exec(pagina)![1]!
  const rodar = () => new Function(roteiro)()

  it('o index.html põe o tema resolvido antes de carregar o site', () => {
    expect(pagina.indexOf('<script>')).toBeLessThan(pagina.indexOf('type="module"'))
    expect(pagina.indexOf('name="theme-color"')).toBeLessThan(pagina.indexOf('<script>'))
    rodar()
    expect(html().dataset.tema).toBe('claro')
    escuroNoSistema = true
    rodar()
    expect([html().dataset.tema, corDoNavegador()]).toEqual(['escuro', '#1b1a18'])
    localStorage.setItem('hub:tema', 'claro')
    rodar()
    expect(html().dataset.tema).toBe('claro')
  })

  it('sem armazenamento e sem matchMedia, fica claro sem quebrar', () => {
    vi.stubGlobal('matchMedia', undefined)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    rodar()
    expect(html().dataset.tema).toBe('claro')
  })
})

describe('o controle está em todas as telas', () => {
  it.each([
    '/',
    '/biblioteca',
    '/hoje',
    '/conectar',
    '/pesquisar',
    '/demonstracao',
    `/assistir/${videoPronto.id}`,
    `/revisao/${videoPronto.id}`,
    `/paineis/${videoPronto.id}`,
    '/preparar/abcdefghijk',
  ])('%s', async (endereco) => {
    expect(aulaPronta.cenas.length).toBeGreaterThan(0)
    window.history.replaceState(null, '', endereco)
    render(<App />)
    const controle = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Tema' })
    expect([...controle.options].map((o) => o.text)).toEqual(['Tema: sistema', 'Tema: claro', 'Tema: escuro'])
    await act(async () => void fireEvent.change(controle, { target: { value: 'escuro' } }))
    expect(localStorage.getItem('hub:tema')).toBe('escuro')
    expect(html().dataset.tema).toBe('escuro')
    window.history.replaceState(null, '', '/')
  })
})
