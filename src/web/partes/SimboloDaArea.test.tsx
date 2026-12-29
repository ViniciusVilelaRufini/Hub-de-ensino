// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AreaSchema, NOMES_AREAS } from '../../shared/tipos'
import { registroPronto } from '../registroPronto'
import { Assunto } from './Assunto'
import { CartaoDeVideo } from './CartaoDeVideo'
import { SimboloDaArea } from './SimboloDaArea'

afterEach(cleanup)

describe('SimboloDaArea', () => {
  it('cada área tem um desenho diferente, que o leitor de tela não lê', () => {
    const desenhos = AreaSchema.options.map((area) => {
      const { container, unmount } = render(<SimboloDaArea area={area} />)
      const svg = container.querySelector('svg')!
      expect(svg.getAttribute('aria-hidden')).toBe('true')
      expect(svg.getAttribute('stroke')).toBe('currentColor')
      expect(svg.innerHTML).not.toBe('')
      const desenho = svg.innerHTML
      unmount()
      return desenho
    })
    expect(desenhos).toHaveLength(15)
    expect(new Set(desenhos).size).toBe(15)
  })

  it.each(AreaSchema.options)('%s: o nome continua escrito ao lado', (area) => {
    const { container } = render(<Assunto area={area} />)
    expect(screen.getByText(`Assunto identificado: ${NOMES_AREAS[area]}`)).toBeTruthy()
    expect(container.querySelector('svg.simbolo-da-area')).toBeTruthy()
  })

  it('no cartão do vídeo estudado, símbolo e nome', () => {
    const { container } = render(<CartaoDeVideo registro={registroPronto()} aoRemover={() => {}} />)
    expect(container.querySelector('svg.simbolo-da-area')).toBeTruthy()
    expect(screen.getByText(/^História · /)).toBeTruthy()
  })
})
