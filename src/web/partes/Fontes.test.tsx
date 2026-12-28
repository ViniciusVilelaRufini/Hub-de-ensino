// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { aulaParada } from '../../shared/exemplos'
import type { Cena } from '../../shared/tipos'
import { Explicacao } from './Explicacao'
import { Fontes } from './Fontes'

afterEach(cleanup)

const fonte = { id: 'a', titulo: 'Um artigo <b>', revista: 'Revista X', ano: 2025, url: 'https://doi.org/10.1/x', tipo: 'diretriz' as const }

describe('Fontes', () => {
  it('sem fontes não aparece nada', () => {
    expect(render(<Fontes fontes={[]} />).container.innerHTML).toBe('')
  })

  it('conta os artigos e mostra revista, ano, tipo e o link para o original em outra aba', () => {
    render(<Fontes fontes={[fonte, { ...fonte, id: 'b', tipo: 'sem-revisao-por-pares' }]} />)
    expect(screen.getByText('Baseado em 2 artigos').closest('details')!.open).toBe(false)
    const [link] = screen.getAllByRole('link', { name: 'Um artigo <b>' })
    expect([link!.getAttribute('href'), link!.getAttribute('target'), link!.getAttribute('rel')]).toEqual([fonte.url, '_blank', 'noopener noreferrer'])
    expect(screen.getByText('Revista X · 2025 · Diretriz')).toBeTruthy()
    expect(document.querySelector('.sem-revisao')!.textContent).toContain('Ainda sem revisão por pares')
    expect(document.querySelectorAll('.sem-revisao')).toHaveLength(1)
  })
})

describe('cena sem artigo de apoio', () => {
  const cena: Cena = { ...aulaParada.cenas[0]!, fonteIds: [] }
  const mostrar = (saude: boolean, c = cena) =>
    render(<Explicacao cena={c} nivel="curioso" glossario={[]} outroJeito={false} aoTrocarJeito={() => {}} tamanho="medio" saude={saude} fontes={[fonte]} />)

  it('em saúde, a cena diz que não tem', () => {
    mostrar(true)
    expect(screen.getByText('Sem artigo de apoio')).toBeTruthy()
  })
  it('nas outras áreas, não diz nada', () => {
    mostrar(false)
    expect(screen.queryByText('Sem artigo de apoio')).toBeNull()
  })
  it('com fonte, mostra a fonte', () => {
    mostrar(true, { ...cena, fonteIds: ['a'] })
    expect(screen.queryByText('Sem artigo de apoio')).toBeNull()
    expect(screen.getByText('Baseado em 1 artigo')).toBeTruthy()
  })
})
