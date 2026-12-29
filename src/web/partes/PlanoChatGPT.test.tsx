// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PlanoChatGPT } from './PlanoChatGPT'
import { anotarPlano } from '../plano'
import { useAvisos } from '../avisos'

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

describe('os avisos de custo seguem a conexão', () => {
  const plano = () => anotarPlano([{ provedor: 'openai', modo: 'login', final: null, ativa: true }])
  const chave = () => anotarPlano([{ provedor: 'openai', modo: 'chave', final: 'abcd', ativa: true }])

  it('com o plano, nenhum fala em cobrança; com chave, o texto de sempre', () => {
    const Avisos = () => {
      const a = useAvisos()
      return <p>{[a.pergunta, a.aula, a.artigo, a.refazer, a.conectar, a.limite].join(' | ')}</p>
    }
    const { container } = render(<Avisos />)
    act(chave)
    expect(container.textContent).toContain('é cobrado')
    act(plano)
    expect(container.textContent).not.toMatch(/cobrad|em alguns minutos/)
    expect(container.textContent!.match(/limites do seu plano do ChatGPT/g)!.length).toBeGreaterThanOrEqual(4)
  })
})
