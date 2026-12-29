// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { aulaPronta } from '../../../shared/aulaPronta'
import type { Aula, Cena, Diagrama, Nivel } from '../../../shared/tipos'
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
        <button id="botao-praticar" onClick={pratica.abrir}>{pratica.exercicios ? 'Continuar praticando' : 'Praticar'}</button>
        <button onClick={pratica.sair}>Sair</button>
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
function errar(certos: string) {
  do {
    const [a, b] = ordem()
    clicar(a!)
    clicar(b!)
  } while (ordem().join('') === certos)
  clicar('Conferir')
  clicar('Ver na aula')
}

beforeEach(() => vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} })))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('voltar aos exercícios leva o foco para o título deles', () => {
  render(<Tela />)
  clicar('Praticar')
  errar('abc')
  expect(document.activeElement!.id).toBe('cena-p')
  clicar('Continuar praticando')
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }))
})

it('cada nível guarda o seu ponto', () => {
  render(<Tela />)
  clicar('Praticar')
  errar('abc')
  clicar('Trocar nível')
  clicar('Praticar')
  expect(ordem().sort().join('')).toBe('def')
  errar('def')
  clicar('Trocar nível')
  clicar('Continuar praticando')
  // O exercício já conferido, com a resposta.
  expect(ordem().join('')).toBe('abc')
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }))
  expect(screen.getByRole('region', { name: 'Ponha na ordem da aula' })).toBeTruthy()
})
