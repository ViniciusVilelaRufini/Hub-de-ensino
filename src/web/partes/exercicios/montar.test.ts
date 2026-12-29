import { describe, expect, it } from 'vitest'
import { aulaPronta } from '../../../shared/aulaPronta'
import { aulaParada } from '../../../shared/exemplos'
import type { Aula, Cena, Diagrama } from '../../../shared/tipos'
import { foraDaOrdem, giroMaisProximo, montarExercicios, type Exercicio } from './montar'

const textos = (t: string) => ({ curioso: t, estudante: t })
const cena = (id: string, diagrama: Diagrama | null, mudancas: Partial<Cena> = {}): Cena => ({
  id,
  inicio: 10,
  fim: 20,
  soEstudante: false,
  titulo: textos(`cena ${id}`),
  explicacao: textos(''),
  outroJeito: textos(''),
  naVidaReal: null,
  fonteIds: [],
  diagrama: { curioso: diagrama, estudante: diagrama },
  ...mudancas,
})
const aula = (cenas: Cena[], glossario: Aula['glossario'] = []): Aula => ({ ...aulaPronta, cenas, glossario })
const passos = (...itens: string[]): Diagrama => ({ tipo: 'passos', itens })
const ciclo = (...nomes: string[]): Diagrama => ({ tipo: 'ciclo', etapas: nomes.map((nome) => ({ nome, descricao: `d ${nome}` })) })
const de = <T extends Exercicio['tipo']>(lista: Exercicio[], tipo: T) =>
  lista.filter((e): e is Extract<Exercicio, { tipo: T }> => e.tipo === tipo)
const SEMENTES = Array.from({ length: 60 }, (_, i) => i)

describe('montarExercicios', () => {
  it('é igual para a mesma semente e muda com outra', () => {
    expect(montarExercicios(aulaPronta, 'estudante', 7)).toEqual(montarExercicios(aulaPronta, 'estudante', 7))
    const variados = new Set(SEMENTES.map((s) => JSON.stringify(montarExercicios(aulaPronta, 'estudante', s))))
    expect(variados.size).toBeGreaterThan(5)
  })

  it('dá no máximo 6, sem repetir, e aproveita os três tipos quando há material', () => {
    const muitas = aula(Array.from({ length: 12 }, (_, i) => cena(`c${i}`, passos(`a${i}`, `b${i}`, `c${i}`))), aulaPronta.glossario)
    for (const s of SEMENTES) {
      const lista = montarExercicios(muitas, 'curioso', s)
      expect(lista).toHaveLength(6)
      expect(new Set(lista.map((e) => e.id)).size).toBe(6)
    }
    expect(new Set(montarExercicios(aulaPronta, 'estudante', 1).map((e) => e.tipo))).toEqual(new Set(['ordenar', 'agrupar', 'ligar']))
  })

  it('nunca entrega a ordem já certa; no ciclo, nem girada', () => {
    for (const s of SEMENTES) {
      const [lista] = de(montarExercicios(aula([cena('p', passos('um', 'dois', 'três'))]), 'curioso', s), 'ordenar')
      expect([...lista!.pecas].sort()).toEqual([...lista!.certos].sort())
      expect(lista!.pecas).not.toEqual(lista!.certos)
      const [volta] = de(montarExercicios(aula([cena('c', ciclo('a', 'b', 'c', 'd'))]), 'curioso', s), 'ordenar')
      expect(volta!.ciclo).toBe(true)
      expect(foraDaOrdem(volta!, volta!.pecas).length).toBeGreaterThan(0)
      for (const l of de(montarExercicios(aulaPronta, 'estudante', s), 'ligar'))
        expect(l.pecas).not.toEqual(l.pares.map((p) => p.significado))
    }
  })

  it('ordenar: só de 3 a 6 itens; com textos repetidos fica de fora', () => {
    const exercicios = montarExercicios(
      aula([
        cena('curta', passos('a', 'b')),
        cena('longa', passos('a', 'b', 'c', 'd', 'e', 'f', 'g')),
        cena('repetida', passos('Mexer', 'assar', ' mexer ')),
        cena('datas', { tipo: 'linha-do-tempo', eventos: [{ quando: '1900', oque: 'x' }, { quando: '1900', oque: 'y' }, { quando: '1910', oque: 'z' }] }),
        cena('boa', passos('a', 'b', 'c', 'd', 'e', 'f')),
      ]),
      'curioso',
      1,
    )
    expect(exercicios.map((e) => e.cenaId)).toEqual(['boa'])
  })

  it('a linha do tempo mostra os fatos e guarda as datas para a resposta', () => {
    const [e] = de(
      montarExercicios(
        aula([cena('t', { tipo: 'linha-do-tempo', eventos: [{ quando: '1760', oque: 'vapor' }, { quando: '1870', oque: 'aço' }, { quando: 'Hoje', oque: 'redes' }] })]),
        'curioso',
        1,
      ),
      'ordenar',
    )
    expect(e!.certos).toEqual(['vapor', 'aço', 'redes'])
    expect(e!.quando).toEqual(['1760', '1870', 'Hoje'])
  })

  it('agrupar: 2 ou 3 grupos, até 8 exemplos, todos os grupos com alguém, sem exemplo ambíguo', () => {
    const grupos = (...g: [string, string[]][]): Diagrama => ({ tipo: 'classificacao', raiz: 'raiz', grupos: g.map(([nome, exemplos]) => ({ nome, exemplos })) })
    const montar = (d: Diagrama, s = 1) => de(montarExercicios(aula([cena('g', d)]), 'curioso', s), 'agrupar')[0]
    for (const s of SEMENTES) {
      const e = montar(grupos(['A', ['1', '2', '3', '4', '5']], ['B', ['6', '7', '8', '9']], ['C', ['10', '1']]), s)!
      expect(e.grupos).toHaveLength(3)
      expect(e.grupos.every((g) => g.itens.length > 0)).toBe(true)
      expect(e.pecas).toHaveLength(8)
      expect(e.pecas).not.toContain('1')
      expect([...e.pecas].sort()).toEqual(e.grupos.flatMap((g) => g.itens).sort())
    }
    expect(montar(grupos(['A', ['1', '2']], ['B', ['3']], ['C', ['4']], ['D', ['5']]))).toBeUndefined()
    expect(montar(grupos(['A', ['1', '2']], ['B', ['2 ', '1']]))).toBeUndefined()
    expect(montar(grupos(['A', ['1', '2', '3']]))).toBeUndefined()
  })

  it('ligar: 4 termos que aparecem nas cenas do nível, com a cena de cada um', () => {
    const glossario = ['alfa', 'beta', 'gama', 'delta', 'secreto'].map((termo) => ({ termo, significado: `quer dizer ${termo}` }))
    const cenas = [
      cena('a', null, { explicacao: textos('alfa e beta') }),
      cena('b', null, { explicacao: textos('gama e delta') }),
      cena('c', null, { explicacao: textos('secreto'), soEstudante: true }),
    ]
    for (const s of SEMENTES) {
      const [e] = de(montarExercicios(aula(cenas, glossario), 'curioso', s), 'ligar')
      expect(e!.pares.map((p) => p.termo).sort()).toEqual(['alfa', 'beta', 'delta', 'gama'])
      expect(e!.pares.find((p) => p.termo === 'gama')!.cenaId).toBe('b')
    }
    const repetido = [...glossario.slice(0, 3), { termo: 'delta', significado: 'quer dizer alfa' }]
    expect(montarExercicios(aula(cenas, repetido), 'curioso', 1)).toEqual([])
  })

  it('respeita o nível: no Curioso, nada das cenas do Estudante', () => {
    const cenas = [cena('todos', passos('a', 'b', 'c')), cena('so', passos('d', 'e', 'f'), { soEstudante: true })]
    expect(montarExercicios(aula(cenas), 'curioso', 1).map((e) => e.cenaId)).toEqual(['todos'])
    expect(montarExercicios(aula(cenas), 'estudante', 1).map((e) => e.cenaId).sort()).toEqual(['so', 'todos'])
    const doNivel = { ...cena('n', null), diagrama: { curioso: null, estudante: passos('a', 'b', 'c') } }
    expect(montarExercicios(aula([doNivel]), 'curioso', 1)).toEqual([])
  })

  it('o mesmo desenho em duas cenas vira um exercício só', () => {
    expect(montarExercicios(aula([cena('x', passos('a', 'b', 'c')), cena('y', passos('a', 'b', 'c'))]), 'curioso', 1)).toHaveLength(1)
  })

  it('sem material, lista vazia', () => {
    expect(montarExercicios(aula([cena('x', null)]), 'estudante', 1)).toEqual([])
    expect(() => montarExercicios(aulaParada, 'curioso', 1)).not.toThrow()
  })
})

describe('conferir a ordem', () => {
  const certos = ['a', 'b', 'c', 'd']
  it('no ciclo, qualquer ponto de partida vale; nos passos, não', () => {
    expect(foraDaOrdem({ certos, ciclo: true }, ['c', 'd', 'a', 'b'])).toEqual([])
    expect(foraDaOrdem({ certos }, ['c', 'd', 'a', 'b'])).not.toEqual([])
    expect(foraDaOrdem({ certos }, certos)).toEqual([])
  })
  it('aponta só as peças fora do lugar, não as que elas empurraram', () => {
    expect(foraDaOrdem({ certos }, ['b', 'c', 'd', 'a'])).toEqual(['a'])
    expect(foraDaOrdem({ certos }, ['a', 'c', 'b', 'd'])).toHaveLength(1)
  })
  it('a resposta do ciclo aparece no giro mais perto do que a pessoa fez', () => {
    expect(giroMaisProximo({ certos, ciclo: true }, ['c', 'd', 'b', 'a'])).toEqual(['c', 'd', 'a', 'b'])
    expect(giroMaisProximo({ certos }, ['c', 'd', 'b', 'a'])).toEqual(certos)
  })
})
