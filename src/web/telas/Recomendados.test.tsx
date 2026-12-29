// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aulaParabola } from '../../shared/exemplos'
import type { Area } from '../../shared/tipos'
import { App } from '../App'
import { guardados, type Guardado } from '../guardados'

const json = (dados: unknown) => new Response(JSON.stringify(dados), { headers: { 'content-type': 'application/json' } })
const id = (letra: string) => letra.repeat(11)
const achado = (letra: string, titulo = `Vídeo ${letra}`) => ({ videoId: id(letra), titulo, canal: 'Canal', duracao: 605, capa: `https://i.ytimg.com/vi/${id(letra)}/mqdefault.jpg` })

let dia = 0
/** Cada chamada é um vídeo estudado mais recente que o anterior. */
function estudar(letra: string, assunto: string, extra: Partial<Guardado> = {}, materia: Area = 'matematica') {
  dia++
  guardados.salvar({
    legenda: { videoId: id(letra), titulo: `Título cru ${letra}`, duracao: 60, idioma: 'pt', temTempos: true, falas: [{ inicio: 0, texto: 'oi' }] },
    aula: { ...aulaParabola, materia, mapa: { ...aulaParabola.mapa, raiz: assunto } },
    nivel: 'curioso', momento: 'ao-vivo', parouEm: 0, terminou: false, respostas: {}, momentos: [], provedor: 'claude',
    atualizadoEm: `2026-12-${String(dia).padStart(2, '0')}T10:00:00.000Z`, ...extra,
  })
}

let buscas: string[]
let chave: string | null
let todos: string[]
let responder: (q: string) => unknown | Promise<unknown>

beforeEach(() => {
  localStorage.clear()
  dia = 0
  buscas = []
  chave = null
  todos = []
  responder = () => ({ ok: true, valor: [] })
  vi.stubGlobal('fetch', async (caminho: string, opcoes?: RequestInit) => {
    todos.push(caminho)
    const url = new URL(caminho, 'http://hub')
    if (url.pathname === '/api/conexoes') return json([])
    if (url.pathname === '/api/conexoes/youtube') {
      if (opcoes?.method === 'PUT') chave = JSON.parse(String(opcoes.body)).chave
      const valor = { final: chave?.slice(-4) ?? null }
      return json(opcoes?.method === 'PUT' ? { ok: true, valor } : valor)
    }
    if (url.pathname !== '/api/pesquisa/videos') throw new Error(`não esperado: ${caminho}`)
    buscas.push(url.searchParams.get('q')!)
    return json(await responder(url.searchParams.get('q')!))
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function abrir() {
  window.history.replaceState(null, '', '/recomendados')
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  await assentar()
}
const assentar = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const blocos = () => screen.queryAllByRole('region').map((r) => r.getAttribute('aria-label'))
const bloco = (nome: string) => within(screen.getByRole('region', { name: nome }))
const titulos = (nome: string) => bloco(nome).queryAllByRole('heading', { level: 3 }).map((h) => h.textContent)

describe('Recomendados', () => {
  it('está no menu, entre Biblioteca e Revisão do dia, e tem título', async () => {
    await abrir()
    const menu = within(screen.getByRole('navigation', { name: 'Principal' })).getAllByRole('link')
    expect(menu.map((a) => a.textContent)).toEqual(['Início', 'Biblioteca', 'Recomendados', 'Revisão do dia', 'Conectar IA'])
    expect(menu[2]!.getAttribute('aria-current')).toBe('page')
    expect(document.title).toBe('Recomendados · Hub de ensino')
  })

  it('aula sem cenas não vira assunto nem gasta busca', async () => {
    estudar('a', 'Clipe de música', { aula: { ...aulaParabola, cenas: [], mapa: { ...aulaParabola.mapa, raiz: 'Clipe de música' } } })
    await abrir()
    expect(blocos()).not.toContain('Clipe de música')
    expect(buscas).toEqual([])
  })

  it('sem vídeo estudado explica, leva ao Início e não busca', async () => {
    await abrir()
    expect(screen.getByText(/Estude um vídeo/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Estudar o primeiro vídeo' }).getAttribute('href')).toBe('/')
    expect(buscas).toEqual([])
  })

  it('um bloco por assunto da aula, do mais recente ao mais antigo, juntando os iguais', async () => {
    estudar('a', 'Juros compostos')
    estudar('b', 'Funções quadráticas')
    estudar('c', 'função quadrática')
    responder = (q) => ({ ok: true, valor: q === 'Juros compostos' ? [achado('j')] : [achado('f')] })
    await abrir()
    expect(blocos()).toEqual(['função quadrática', 'Juros compostos'])
    expect(buscas.sort()).toEqual(['Juros compostos', 'função quadrática'])
    expect(bloco('função quadrática').getByText('Porque você estudou: Título cru c')).toBeTruthy()
  })

  it('até 4 por bloco, sem os já estudados nem os repetidos; o clique leva à preparação', async () => {
    estudar('a', 'Juros')
    estudar('b', 'Frações', { nivel: 'estudante', momento: 'no-final' })
    responder = (q) => ({ ok: true, valor: (q === 'Frações' ? ['a', 'b', 'c', 'd', 'e', 'f', 'g'] : ['c', 'f', 'g', 'h']).map((l) => achado(l, l)) })
    await abrir()
    expect(titulos('Frações')).toEqual(['c', 'd', 'e', 'f'])
    expect(titulos('Juros')).toEqual(['g', 'h'])
    const link = bloco('Frações').getByRole('link', { name: 'Estudar este vídeo: c' })
    expect(link.getAttribute('href')).toBe(`/preparar/${id('c')}?nivel=estudante&momento=no-final`)
    expect(bloco('Frações').getAllByText('Canal · 10:05')).toHaveLength(4)
  })

  it('enquanto busca, guarda o lugar dos cartões; com o resultado, os esqueletos somem', async () => {
    estudar('a', 'Luz')
    let soltar!: (r: unknown) => void
    responder = () => new Promise((r) => (soltar = r))
    await abrir()
    expect(bloco('Luz').getByText('Buscando vídeos…')).toBeTruthy()
    await waitFor(() => expect(document.querySelectorAll('.esqueletos[aria-hidden="true"] > *')).toHaveLength(4))
    soltar({ ok: true, valor: [achado('x')] })
    await assentar()
    expect(titulos('Luz')).toEqual(['Vídeo x'])
    expect(document.querySelector('.esqueletos')).toBeNull()
  })

  it('a busca que falha tira os esqueletos', async () => {
    estudar('a', 'Luz')
    let soltar!: (r: unknown) => void
    responder = () => new Promise((r) => (soltar = r))
    await abrir()
    await waitFor(() => expect(document.querySelector('.esqueletos')).toBeTruthy())
    soltar({ ok: false, erro: 'indisponivel' })
    await assentar()
    expect(bloco('Luz').getByText('Não deu para buscar os vídeos agora.')).toBeTruthy()
    expect(document.querySelector('.esqueletos')).toBeNull()
  })

  it('o segundo bloco espera o primeiro, para não trocar vídeos de lugar', async () => {
    estudar('a', 'Juros')
    estudar('b', 'Frações')
    let soltar = () => {}
    const espera = new Promise<void>((r) => (soltar = r))
    responder = async (q) => {
      if (q === 'Frações') await espera
      return { ok: true, valor: [achado('c', 'repetido')] }
    }
    await abrir()
    expect(titulos('Juros')).toEqual([])
    soltar()
    await assentar()
    expect(titulos('Frações')).toEqual(['repetido'])
    expect(bloco('Juros').getByText('Nenhum vídeo novo sobre este assunto.')).toBeTruthy()
  })

  it('busca sozinho só os 3 mais recentes; o botão traz de 3 em 3', async () => {
    'abcdefgh'.split('').forEach((l, i) => estudar(l, `Assunto ${i + 1}`))
    await abrir()
    expect(buscas.sort()).toEqual(['Assunto 6', 'Assunto 7', 'Assunto 8'])
    const mais = () => screen.queryByRole('button', { name: 'Mostrar mais assuntos' })
    fireEvent.click(mais()!)
    await assentar()
    expect(buscas).toHaveLength(6)
    fireEvent.click(mais()!)
    await assentar()
    expect(buscas).toHaveLength(8)
    expect(blocos()).toHaveLength(8)
    expect(mais()).toBeNull()
  })

  it('sem chave: pede a chave ali mesmo e, ao salvar, os vídeos aparecem sem sair da tela', async () => {
    'abcd'.split('').forEach((l, i) => estudar(l, `Assunto ${i + 1}`))
    responder = () => (chave ? { ok: true, valor: [achado('z', 'Chegou')] } : { ok: false, erro: 'sem-chave' })
    await abrir()
    expect(screen.getByRole('region', { name: 'Busca de vídeos no YouTube' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Assunto 4, Assunto 3, Assunto 2')
    fireEvent.change(screen.getByLabelText('Chave do YouTube'), { target: { value: 'AIzaSy-teste' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await assentar()
    await assentar()
    expect(window.location.pathname).toBe('/recomendados')
    expect(titulos('Assunto 4')).toEqual(['Chegou'])
    expect(screen.queryByLabelText('Chave do YouTube')).toBeNull()
    expect(buscas).toHaveLength(6)
  })

  it('nenhum botão ou link de assunto leva ao YouTube', async () => {
    estudar('a', 'Juros')
    await abrir()
    expect([...document.querySelectorAll('main a')].filter((a) => a.getAttribute('href')!.includes('youtube.com'))).toEqual([])
  })

  it.each([
    ['chave-recusada', 'O YouTube recusou a chave guardada.'],
    ['limite', 'O limite de buscas de hoje acabou.'],
    ['indisponivel', 'Não deu para buscar os vídeos agora.'],
  ])('%s num bloco não derruba os outros', async (erro, mensagem) => {
    estudar('a', 'Juros')
    estudar('b', 'Frações')
    responder = (q) => (q === 'Frações' ? { ok: false, erro } : { ok: true, valor: [achado('c', 'sobrou')] })
    await abrir()
    expect(screen.getByRole('region', { name: 'Frações' }).textContent).toContain(mensagem)
    expect(titulos('Juros')).toEqual(['sobrou'])
  })

  it('assunto de emergência ou que pede método não gera recomendação nem busca', async () => {
    estudar('a', 'Juros')
    estudar('b', 'como se matar')
    estudar('c', 'quantos remédios tomar para morrer')
    await abrir()
    expect(blocos()).toEqual(['Juros'])
    expect(buscas).toEqual(['Juros'])
  })

  it('só assuntos barrados: diz que não há o que recomendar', async () => {
    estudar('b', 'como se matar')
    await abrir()
    expect(screen.getByText('Não há assunto para recomendar agora.')).toBeTruthy()
    expect(buscas).toEqual([])
  })

  it('sem assunto na aula usa o título; o texto do YouTube é só texto; saúde tem o rodapé de saúde', async () => {
    estudar('a', '  ', {}, 'saude')
    responder = () => ({ ok: true, valor: [achado('c', '<img src=x onerror=alert(1)>')] })
    await abrir()
    expect(blocos()).toEqual(['Título cru a'])
    expect(document.querySelector('img[src="x"]')).toBeNull()
    expect(screen.getByText('Conteúdo educativo. Não substitui orientação médica.')).toBeTruthy()
    expect(todos.every((p) => p === '/api/conexoes' || p.startsWith('/api/pesquisa/videos'))).toBe(true)
  })
})
