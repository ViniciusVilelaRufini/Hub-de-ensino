// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { aulaPronta } from '../../../shared/aulaPronta'
import type { Aula, Cena, Diagrama, Nivel } from '../../../shared/tipos'
import { ligarRota } from '../../rota'
import { PraticarNaRevisao, usePratica } from './PraticarNaRevisao'

const textos = (t: string) => ({ curioso: t, estudante: t })
const passos = (...itens: string[]): Diagrama => ({ tipo: 'passos', itens })
const cena: Cena = {
  id: 'p', inicio: 1, fim: 2, soEstudante: false, titulo: textos('p'), explicacao: textos(''), outroJeito: textos(''), naVidaReal: null, fonteIds: [],
  diagrama: { curioso: passos('a', 'b', 'c'), estudante: passos('d', 'e', 'f') },
}
const aula: Aula = { ...aulaPronta, cenas: [cena], glossario: [] }

function Tela() {
  const [nivel, setNivel] = useState<Nivel>('curioso')
  const pratica = usePratica(aula, nivel)
  return (
    <>
      <PraticarNaRevisao pratica={pratica} />
      <main hidden={pratica.aberta}>
        <article id="cena-p" tabIndex={-1} />
        <button onClick={() => setNivel(nivel === 'curioso' ? 'estudante' : 'curioso')}>Trocar nível</button>
        <button id="botao-praticar" onClick={pratica.abrir}>{pratica.exercicios ? 'Continuar' : 'Praticar'}</button>
      </main>
    </>
  )
}

const botao = (nome: string) => screen.getByRole('button', { name: nome })
const clicar = (nome: string) => {
  act(() => botao(nome).focus())
  fireEvent.click(botao(nome))
}
const ordem = () => screen.getAllByRole('button').flatMap((b) => b.dataset.id ?? [])
/** Mexe até ficar errado, confere e vai ver a cena. */
async function errar(certos: string) {
  do {
    const [a, b] = ordem()
    clicar(a!)
    clicar(b!)
  } while (ordem().join('') === certos)
  clicar('Conferir')
  // Fechar volta no histórico, e o navegador só avisa depois.
  await act(async () => {
    const volta = new Promise((ok) => window.addEventListener('popstate', ok, { once: true }))
    clicar('Ver na aula')
    await volta
  })
}

let desligar: () => void
beforeEach(() => {
  window.history.replaceState(null, '', '/revisao/ppppppppppp')
  desligar = ligarRota()
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => {
  cleanup()
  desligar()
  vi.unstubAllGlobals()
})

it('voltar aos exercícios leva o foco para o título deles', async () => {
  render(<Tela />)
  clicar('Praticar')
  await errar('abc')
  expect(document.activeElement!.id).toBe('cena-p')
  clicar('Continuar')
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }))
})

it('cada nível guarda o seu ponto', async () => {
  render(<Tela />)
  clicar('Praticar')
  await errar('abc')
  clicar('Trocar nível')
  clicar('Praticar')
  expect(ordem().sort().join('')).toBe('def')
  await errar('def')
  clicar('Trocar nível')
  clicar('Continuar')
  // O exercício já conferido, com a resposta.
  expect(ordem().join('')).toBe('abc')
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }))
  expect(screen.getByRole('region', { name: 'Ponha na ordem da aula' })).toBeTruthy()
})
