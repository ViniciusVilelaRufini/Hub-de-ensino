import { describe, expect, it } from 'vitest'
import { aulaParada } from '../shared/exemplos'
import type { Aula } from '../shared/tipos'
import { cenasDoNivel, cenaVisivel, situacaoEm } from './sincronia'

const semTempos: Aula = {
  ...aulaParada,
  cenas: aulaParada.cenas.map((cena) => ({ ...cena, inicio: null, fim: null })),
}

describe('cenasDoNivel', () => {
  it('esconde do Curioso as cenas só de Estudante', () => {
    expect(cenasDoNivel(aulaParada, 'curioso').map((c) => c.id)).toEqual(['sinais', 'fv', 'assistolia', 'pulso'])
    expect(cenasDoNivel(aulaParada, 'estudante')).toEqual(aulaParada.cenas)
  })
})

describe('situacaoEm', () => {
  it('antes da primeira cena não há cena, e a próxima é a primeira', () => {
    expect(situacaoEm(aulaParada, 10, 'curioso')).toMatchObject({
      cena: null,
      indice: -1,
      quieto: true,
      proxima: { id: 'sinais' },
    })
  })

  it('acha a cena do momento', () => {
    expect(situacaoEm(aulaParada, 141, 'curioso')).toMatchObject({
      cena: { id: 'fv' },
      indice: 1,
      quieto: false,
      proxima: { id: 'assistolia' },
    })
    expect(situacaoEm(aulaParada, 230, 'estudante').cena?.id).toBe('massagem')
  })

  it('entre cenas, mantém a anterior e avisa que está quieto', () => {
    expect(situacaoEm(aulaParada, 200, 'curioso')).toMatchObject({ cena: { id: 'fv' }, quieto: true })
  })

  it('no Curioso, durante cena só de Estudante, mostra a anterior', () => {
    expect(situacaoEm(aulaParada, 230, 'curioso')).toMatchObject({
      cena: { id: 'fv' },
      indice: 1,
      quieto: true,
      proxima: { id: 'assistolia' },
    })
  })

  it('conta o índice entre as cenas do nível', () => {
    expect(situacaoEm(aulaParada, 320, 'curioso').indice).toBe(2)
    expect(situacaoEm(aulaParada, 320, 'estudante').indice).toBe(3)
  })

  it('inclui o começo e exclui o fim', () => {
    expect(situacaoEm(aulaParada, 135, 'curioso')).toMatchObject({ cena: { id: 'fv' }, quieto: false })
    expect(situacaoEm(aulaParada, 190, 'curioso')).toMatchObject({ cena: { id: 'fv' }, quieto: true })
  })

  it('depois da última cena não há próxima', () => {
    expect(situacaoEm(aulaParada, 510, 'curioso')).toMatchObject({ cena: { id: 'pulso' }, quieto: true, proxima: null })
  })

  it.each([Number.NaN, -30])('trata o tempo %s como 0', (t) => {
    const cedo: Aula = { ...aulaParada, cenas: [{ ...aulaParada.cenas[0]!, inicio: 0 }] }
    expect(situacaoEm(cedo, t, 'curioso')).toMatchObject({ cena: { id: 'sinais' }, quieto: false })
  })

  it('aula sem tempos não tem cena nem próxima', () => {
    expect(situacaoEm(semTempos, 100, 'estudante')).toEqual({ cena: null, indice: -1, quieto: true, proxima: null })
  })
})

describe('cenaVisivel', () => {
  it('a cena fixada vale enquanto o vídeo anda', () => {
    expect(cenaVisivel(aulaParada, 320, 'estudante', 'fv')?.id).toBe('fv')
    expect(cenaVisivel(semTempos, 0, 'curioso', 'fv')?.id).toBe('fv')
  })

  it('sem fixar, é a cena do momento', () => {
    expect(cenaVisivel(aulaParada, 320, 'estudante', null)?.id).toBe('assistolia')
    expect(cenaVisivel(aulaParada, 10, 'estudante', null)).toBeNull()
  })

  it('fixada só de Estudante, ao trocar para Curioso, dá lugar à cena anterior', () => {
    expect(cenaVisivel(aulaParada, 230, 'curioso', 'massagem')?.id).toBe('fv')
  })

  it('fixada que não existe dá lugar à cena do momento', () => {
    expect(cenaVisivel(aulaParada, 141, 'curioso', 'sumiu')?.id).toBe('fv')
  })
})

describe('cena fixada que o nível não mostra, antes da primeira cena visível', () => {
  const [a, b] = aulaParada.cenas
  const aula = (...cenas: typeof aulaParada.cenas) => ({ ...aulaParada, cenas })

  it('mostra a anterior visível, ou a primeira visível', () => {
    const soDele = { ...b!, id: 'dele', soEstudante: true }
    expect(cenaVisivel(aula(a!, soDele), 0, 'curioso', 'dele')?.id).toBe(a!.id)
    const primeira = { ...a!, id: 'dele', soEstudante: true }
    expect(cenaVisivel(aula(primeira, b!), 0, 'curioso', 'dele')?.id).toBe(b!.id)
  })

  it('sem nada fixado, antes da primeira continua sem cena', () => {
    expect(cenaVisivel(aulaParada, 0, 'curioso', null)).toBeNull()
  })
})
