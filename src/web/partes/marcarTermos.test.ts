import { describe, expect, it } from 'vitest'
import { marcarTermos } from './marcarTermos'

const entrada = (termo: string) => ({ termo, significado: `sobre ${termo}` })
const marcados = (texto: string, ...termos: string[]) =>
  marcarTermos(texto, termos.map(entrada)).flatMap((p) => (typeof p === 'string' ? [] : [p.termo]))

describe('marcarTermos', () => {
  it('ignora maiúsculas e mantém o texto como foi escrito', () => {
    expect(marcarTermos('Assistolia não choca.', [entrada('assistolia')])).toEqual([
      { termo: 'Assistolia', significado: 'sobre assistolia' },
      ' não choca.',
    ])
  })

  it('prefere o termo mais longo', () => {
    expect(marcados('A fibrilação ventricular é grave.', 'fibrilação', 'fibrilação ventricular')).toEqual([
      'fibrilação ventricular',
    ])
  })

  it('marca só palavras inteiras, contando acentos como letras', () => {
    expect(marcados('A desfibrilação e o pé direito.', 'fibrilação', 'p')).toEqual([])
    expect(marcados('raízes, (raízes).', 'raíz')).toEqual([])
    expect(marcados('A perfusão, enfim.', 'perfusão')).toEqual(['perfusão'])
    expect(marcados('Quanto vale o Δ?', 'Δ')).toEqual(['Δ'])
  })

  it('marca só a primeira ocorrência de cada termo', () => {
    expect(marcarTermos('pulso e Pulso', [entrada('pulso')])).toEqual([
      { termo: 'pulso', significado: 'sobre pulso' },
      ' e Pulso',
    ])
  })

  it('trata símbolos do termo como texto, e devolve o texto inteiro sem glossário', () => {
    expect(marcados('Calcule f(x) agora.', 'f(x)', '.*')).toEqual(['f(x)'])
    expect(marcarTermos('nada', [])).toEqual(['nada'])
  })
})
