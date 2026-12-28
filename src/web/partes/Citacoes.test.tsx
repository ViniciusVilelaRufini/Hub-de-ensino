// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ComCitacoes } from './Resposta'

afterEach(cleanup)

describe('citações no texto da resposta', () => {
  const fontes = [{ titulo: 'Banco Central', url: 'https://www.bcb.gov.br/a' }]
  it('o número vira link para a fonte; número sem fonte some', () => {
    render(<p><ComCitacoes texto="Rende ⟦1⟧ e mais ⟦7⟧ [2]." fontes={fontes} /></p>)
    const link = screen.getByRole('link', { name: 'Fonte 1: Banco Central' })
    expect([link.textContent, link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]).toEqual([
      '[1]', fontes[0]!.url, '_blank', 'noopener noreferrer',
    ])
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(document.querySelector('p')!.textContent).toBe('Rende [1] e mais  [2].')
  })
})
