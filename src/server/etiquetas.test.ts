import { describe, expect, it } from 'vitest'
import { encontrar, radicais } from './etiquetas'

const tema = (id: string, ...palavras: string[]) => ({ id, titulo: id, etiquetas: [], palavras })

describe('radicais', () => {
  it('acento, maiúscula, pontuação e plural não fazem diferença', () => {
    expect(radicais('Funções, REVOLUÇÕES!')).toBe(radicais('função revolução'))
    expect(radicais('as imagens')).toBe(radicais('AS IMAGEM'))
    expect(radicais('luzes e mares')).toBe(radicais('luz e mar'))
    expect(radicais('Células')).toBe('celula')
    expect(radicais('  ')).toBe('')
  })
})

describe('encontrar', () => {
  it('a palavra só casa inteira', () => {
    const temas = [tema('a', 'guerra'), tema('b', 'célula')]
    expect(encontrar(temas, 'o aquecimento e as guerrilhas celulares')).toEqual([])
    expect(encontrar(temas, 'As Guerras e a CELULA').map((t) => t.id).sort()).toEqual(['a', 'b'])
  })

  it('palavra que está em qualquer texto não diz o assunto', () => {
    expect(encontrar([tema('a', 'como', 'depois')], 'como foi depois')).toEqual([])
  })

  it('no máximo 12, os mais casados primeiro', () => {
    const temas = Array.from({ length: 20 }, (_, i) => tema(`t${i}`, 'energia'))
    temas.push(tema('melhor', 'energia', 'transformação de energia'))
    const achados = encontrar(temas, 'a transformação de energia')
    expect(achados).toHaveLength(12)
    expect(achados[0]!.id).toBe('melhor')
  })
})

describe('português e espanhol', () => {
  const tema = { titulo: 'Revolução industrial', etiquetas: ['papel', 'guerra'], palavras: [] }
  it.each(['revoluções industriais', 'os papéis', 'quem foi que fez a guerra', 'como fue la guerra'])('%s', (q) => {
    expect(encontrar([tema], q)).toHaveLength(1)
  })
  it('só palavras vazias não acham nada', () => {
    expect(encontrar([tema], 'quem foi entre los que')).toEqual([])
  })
})
