// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Custo } from '../partes/Resposta'

afterEach(cleanup)

describe('o custo de uma chamada cortada', () => {
  it('é um piso, não um valor', () => {
    render(<Custo valor={0.07} peloMenos />)
    expect(screen.getByText('Este pedido custou pelo menos US$ 0,07 na sua conta: a chamada foi cortada no meio.')).toBeTruthy()
  })
})
