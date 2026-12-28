// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Artigos } from './Artigos'

const artigo = { id: 'a', titulo: '<img src=x>', revista: 'Revista X', ano: 2024, url: 'https://doi.org/10.1/x', tipo: 'revisao' as const, gratuito: true }
const responder = (dados: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(dados))))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Artigos', () => {
  it('lista título, revista, ano, tipo e acesso gratuito; o título é só texto', async () => {
    responder({ ok: true, valor: [artigo, { ...artigo, id: 'b', titulo: 'Manuscrito', tipo: 'sem-revisao-por-pares', gratuito: false, ano: null }] })
    render(<Artigos texto="inflação & juros" />)
    const link = await screen.findByRole('link', { name: '<img src=x>' })
    expect([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]).toEqual([artigo.url, '_blank', 'noopener noreferrer'])
    expect(document.querySelector('img')).toBeNull()
    expect(screen.getByText('Revista X · 2024 · Revisão')).toBeTruthy()
    expect(screen.getAllByText('Acesso gratuito')).toHaveLength(1)
    expect(document.querySelector('.sem-revisao')!.textContent).toBe('Revista X · Ainda sem revisão por pares')
    expect(vi.mocked(fetch).mock.calls[0]![0]).toBe('/api/pesquisa/artigos?q=infla%C3%A7%C3%A3o+%26+juros')
  })

  it('título todo em maiúsculas vira frase; o original fica no atributo title', async () => {
    const grito = 'EFEITO DA INFLAÇÃO NOS JUROS: UMA REVISÃO. PARTE 2'
    responder({ ok: true, valor: [{ ...artigo, titulo: grito }, { ...artigo, id: 'b', titulo: 'O papel do DNA' }] })
    render(<Artigos texto="x" />)
    const link = await screen.findByRole('link', { name: 'Efeito da inflação nos juros: Uma revisão. Parte 2' })
    expect(link.getAttribute('title')).toBe(grito)
    expect(screen.getByRole('link', { name: 'O papel do DNA' }).getAttribute('title')).toBeNull()
  })

  it.each([
    [{ ok: true, valor: [] }, 'Nenhum artigo encontrado.'],
    [{ ok: false, erro: 'limite' }, 'Não deu para buscar os artigos agora.'],
    [{}, 'Não deu para buscar os artigos agora.'],
  ])('resposta %j', async (dados, texto) => {
    responder(dados)
    render(<Artigos texto="x" />)
    expect(await screen.findByText(texto)).toBeTruthy()
  })
})
