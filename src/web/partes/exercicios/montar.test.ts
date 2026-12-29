import { describe, expect, it, vi } from 'vitest'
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

  it('textos que só mudam em acento, pontuação ou maiúscula contam como iguais', () => {
    const grupos: Diagrama = { tipo: 'classificacao', raiz: 'r', grupos: [{ nome: 'A', exemplos: ['Ovo', 'leite'] }, { nome: 'B', exemplos: ['ovo.', 'pão', 'maçã'] }] }
    for (const s of SEMENTES) {
      const [e] = de(montarExercicios(aula([cena('g', grupos)]), 'curioso', s), 'agrupar')
      expect([...e!.pecas].sort()).toEqual(['leite', 'maçã', 'pão'])
    }
    expect(montarExercicios(aula([cena('p', passos('Ligue 192', 'ligue: 192!', 'espere'))]), 'curioso', 1)).toEqual([])
    expect(montarExercicios(aula([cena('p', passos('Água', 'agua', 'fogo'))]), 'curioso', 1)).toEqual([])
    // Sinal e vírgula de número mudam o sentido: continuam diferentes.
    expect(montarExercicios(aula([cena('p', passos('x = −5', 'x = 5', 'x = 1,5', 'x = 15', 'x²', 'x'))]), 'curioso', 1)).toHaveLength(1)
  })

  it('ligar: nunca junta um termo com o significado que fala dele, nem dois significados quase iguais', () => {
    const g = (termo: string, significado: string) => ({ termo, significado })
    const glossario = [
      g('PCR', 'O coração para de bater.'), g('parada', 'O coracao para de bater'),
      g('átomo', 'menor parte de um elemento'), g('molécula', 'dois ou mais Atomos unidos'),
      g('alfa', 'primeira letra'), g('beta', 'segunda letra'),
    ]
    const cenas = [cena('a', null, { explicacao: textos('PCR parada átomo molécula alfa beta') })]
    for (const s of SEMENTES) {
      const [e] = de(montarExercicios(aula(cenas, glossario), 'curioso', s), 'ligar')
      const termos = e!.pares.map((p) => p.termo)
      expect(termos).toHaveLength(4)
      expect(termos.includes('PCR') && termos.includes('parada')).toBe(false)
      expect(termos.includes('átomo') && termos.includes('molécula')).toBe(false)
    }
    // Só três combinam entre si: sem exercício, em qualquer sorteio.
    for (const s of SEMENTES) expect(montarExercicios(aula(cenas, glossario.slice(1, 5)), 'curioso', s)).toEqual([])
  })

  it('a linha do tempo não entrega a ordem no texto: tira a numeração, ou deixa o fato de fora', () => {
    const tempo = (...oque: string[]): Diagrama => ({ tipo: 'linha-do-tempo', eventos: oque.map((o, i) => ({ quando: `${1700 + i * 50}`, oque: o })) })
    const montar = (d: Diagrama) => de(montarExercicios(aula([cena('t', d)]), 'curioso', 1), 'ordenar')[0]
    expect(montar(tempo('1ª: carvão', '2.ª – aço', '3) rádio', '4. redes'))!.certos).toEqual(['carvão', 'aço', 'rádio', 'redes'])
    expect(montar(tempo('Primeira: carvão', 'Segunda: aço', 'Terceira: rádio'))!.certos).toEqual(['carvão', 'aço', 'rádio'])
    const semGuerra = montar(tempo('vapor', 'Primeira Guerra', 'rádio', '2ª Guerra', 'redes'))!
    expect(semGuerra.certos).toEqual(['vapor', 'rádio', 'redes'])
    expect(semGuerra.quando).toEqual(['1700', '1800', '1900'])
    expect(montar(tempo('Primeira Guerra', 'Segunda Guerra', 'Guerra Fria'))).toBeUndefined()
    // Números que são do fato ficam.
    expect(montar(tempo('13 colônias livres', '2.500 soldados', 'Segunda-feira negra'))!.certos).toEqual(['13 colônias livres', '2.500 soldados', 'Segunda-feira negra'])
    expect(montar(passos('1. bater', '2. assar', '3. comer'))!.certos).toEqual(['bater', 'assar', 'comer'])
  })

  it('só tira a numeração quando a lista toda é numerada 1, 2, 3; senão, nenhum texto muda', () => {
    const tempo = (...oque: string[]): Diagrama => ({ tipo: 'linha-do-tempo', eventos: oque.map((o, i) => ({ quando: `${1700 + i * 50}`, oque: o })) })
    const certos = (d: Diagrama) => de(montarExercicios(aula([cena('t', d)]), 'curioso', 1), 'ordenar')[0]?.certos
    const intactas = [
      ['8 - 3 = 5', '10: 2 = 5', 'x = 5'],
      ['1 – 2 dias: febre', '2 – 3 dias: manchas', '3 – 5 dias: melhora'],
      ['1 - x = 0', '2 - x = 0', '3 - x = 0'],
      ['11 - 13 anos: infância', '14 - 18 anos: adolescência', '19 - 25 anos: juventude'],
      ['3 - 0 no placar', 'fim do jogo', 'festa'],
      ['1: 2 = 0,5', '2: 2 = 1', '3: 2 = 1,5'],
    ]
    for (const lista of intactas) {
      expect(certos(passos(...lista))).toEqual(lista)
      expect(certos(tempo(...lista))).toEqual(lista)
      expect(certos(ciclo(...lista))).toEqual(lista)
    }
    // Numeração pela metade ou fora de ordem: nos passos, o texto fica como veio.
    for (const lista of [['1. bater', 'assar', '3. comer'], ['2. bater', '1. assar', '3. comer'], ['1. bater', '2. assar', '8 - 3 = 5']])
      expect(certos(passos(...lista))).toEqual(lista)
    // Na linha do tempo, o fato que diz o lugar dele sai; os outros não mudam.
    expect(certos(tempo('1. vapor', 'aço', '8 - 3 = 5', '4ª: redes', 'nuvem'))).toEqual(['aço', '8 - 3 = 5', 'nuvem'])
    expect(certos(tempo('1. Primeira Guerra', '2. rádio', '3. TV', '4. redes'))).toEqual(['rádio', 'TV', 'redes'])
  })

  it('o ciclo numerado também perde a numeração', () => {
    const [e] = de(montarExercicios(aula([cena('c', ciclo('1. sobe', '2. esfria', '3. chove'))]), 'curioso', 1), 'ordenar')
    expect(e!.certos).toEqual(['sobe', 'esfria', 'chove'])
    expect(e!.ciclo).toBe(true)
  })

  it('≠ não é =', () => {
    expect(montarExercicios(aula([cena('p', passos('a = b', 'a ≠ b', 'c'))]), 'curioso', 1)).toHaveLength(1)
  })

  it('com um glossário grande, limpa cada texto uma vez só', () => {
    const nomes = Array.from({ length: 60 }, (_, i) => `termo${String.fromCharCode(97 + (i % 26))}${i}x`)
    // Todo significado fala de todos os outros termos: a busca vai até o fim sem achar.
    const glossario = nomes.map((termo, i) => ({ termo, significado: `${i} ${nomes.join(' ')}` }))
    const limpar = vi.spyOn(String.prototype, 'normalize')
    montarExercicios(aula([cena('a', null, { explicacao: textos(nomes.join(' ')) })], glossario), 'curioso', 1)
    const vezes = limpar.mock.calls.length
    limpar.mockRestore()
    expect(vezes).toBeLessThan(1000)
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
