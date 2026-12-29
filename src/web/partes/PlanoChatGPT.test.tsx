// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PlanoChatGPT } from './PlanoChatGPT'
import { anotarPlano } from '../plano'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('o uso do plano à vista', () => {
  it('sem o login do ChatGPT em uso, nada aparece', () => {
    anotarPlano([{ provedor: 'openai', modo: 'chave', final: 'abcd', ativa: true }])
    const { container } = render(<PlanoChatGPT />)
    expect(container.textContent).toBe('')
  })

  it('com ele, diz e leva a gerenciar; no limite, isso vira a ação principal', () => {
    anotarPlano([{ provedor: 'openai', modo: 'login', final: null, ativa: true }])
    const { rerender } = render(<PlanoChatGPT />)
    expect(screen.getByText(/Usando o plano do ChatGPT/)).toBeTruthy()
    const link = () => screen.getByRole('link', { name: 'Gerenciar uso' })
    expect(link().getAttribute('href')).toBe('https://chatgpt.com/settings/usage')
    expect(link().className).not.toContain('principal')
    rerender(<PlanoChatGPT limite />)
    expect(link().className).toContain('principal')
  })
})
