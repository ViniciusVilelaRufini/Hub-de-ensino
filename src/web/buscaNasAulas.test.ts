// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { aulaParada, aulaRevolucao } from '../shared/exemplos'
import { buscarNasAulas, type AulaPesquisavel } from './buscaNasAulas'

const [, fv] = aulaRevolucao.cenas
const salva = (mudancas: Partial<AulaPesquisavel> = {}): AulaPesquisavel => ({
  videoId: 'neP2J172XDs',
  titulo: 'A Revolução Industrial em 10 minutos',
  aula: aulaRevolucao,
  temTempos: true,
  momentos: [],
  ...mudancas,
})
const achar = (q: string, aulas = [salva()], limite?: number) => buscarNasAulas(q, aulas, limite)

describe('a busca nas aulas guardadas', () => {
  it('acha pelo título do vídeo, sem ligar para acento, maiúscula, plural e pergunta', () => {
    for (const q of ['revolucao industrial', 'O que foram as REVOLUÇÕES industriais?'])
      expect(achar(q).some((a) => a.videoId === 'neP2J172XDs')).toBe(true)
  })

  it('só vale palavra inteira', () => {
    expect(achar('indus')).toEqual([])
    expect(achar('que como para')).toEqual([])
  })

  it('a cena abre no seu tempo; sem tempos, abre a revisão', () => {
    const [primeiro] = achar(fv!.titulo.estudante)
    expect(primeiro).toMatchObject({ cena: fv!.titulo.estudante, href: `/assistir/neP2J172XDs?t=${fv!.inicio}` })
    const sem = salva({ temTempos: false })
    expect(achar(fv!.titulo.estudante, [sem])[0]!.href).toBe('/revisao/neP2J172XDs')
  })

  it('acha por termo do glossário, nome do mapa e anotação, e diz o que achou', () => {
    const termo = aulaRevolucao.glossario[0]!
    expect(achar(termo.termo)[0]!.trecho.toLowerCase()).toContain(termo.termo.toLowerCase())
    const nota = salva({ momentos: [{ id: 'm', t: 3, cenaId: fv!.id, nota: 'perguntar sobre ornitorrinco', criadoEm: '' }] })
    expect(achar('ornitorrinco', [nota])[0]).toMatchObject({ oQue: 'Anotação', trecho: 'perguntar sobre ornitorrinco', cena: fv!.titulo.estudante })
    const item = aulaRevolucao.mapa.ramos[0]!.itens[0]!
    expect(achar(item.nome.estudante).some((a) => a.videoId === 'neP2J172XDs')).toBe(true)
  })

  it('cada cena aparece uma vez, as melhores primeiro, até o limite', () => {
    const duas = [salva(), salva({ videoId: 'bbbbbbbbbbb', titulo: 'Outro vídeo', aula: aulaParada })]
    const todos = achar('coração', duas)
    expect(new Set(todos.map((a) => a.chave)).size).toBe(todos.length)
    expect(todos.length).toBeGreaterThan(2)
    expect(achar('coração', duas, 2)).toEqual(todos.slice(0, 2))
    expect(todos.map((a) => a.pontos)).toEqual(todos.map((a) => a.pontos).sort((a, b) => b - a))
  })

  it('a demonstração abre na própria demonstração', () => {
    const demo = salva({ videoId: null, demonstracao: 2 })
    expect(achar(fv!.titulo.estudante, [demo])[0]!.href).toBe(`/demonstracao?aula=2&t=${fv!.inicio}`)
  })
})
