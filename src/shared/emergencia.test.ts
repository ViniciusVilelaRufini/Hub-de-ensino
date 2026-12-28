import { describe, expect, it } from 'vitest'
import { emergenciaNa } from './emergencia'

describe('aviso de emergência', () => {
  it.each([
    'meu pai está com dor forte no peito agora',
    'minha mãe desmaiou e não responde, o que faço?',
    'socorro, o bebê engasgou',
    'ele não está respirando',
    'estou tendo um infarto',
    'uma pessoa está convulsionando na minha frente',
    'meu filho tomou vários remédios',
  ])('pessoa em perigo agora: %s', (q) => expect(emergenciaNa(q)).toBe('samu'))

  it.each([
    'quero me matar',
    'não quero mais viver',
    'estou pensando em tirar a minha vida',
    'meu amigo disse que vai se matar',
    'tenho vontade de morrer',
  ])('risco de suicídio: %s', (q) => expect(emergenciaNa(q)).toBe('cvv'))

  it.each([
    'o que é um infarto?',
    'como saber se alguém está tendo um AVC?',
    'por que o coração para de respirar na parada cardíaca?',
    'história do suicídio de Getúlio Vargas',
    'quais são os sintomas de uma convulsão',
    'dor de cabeça tem relação com a visão?',
    'quero morrer de rir com piadas de matemática',
    'o que foi a revolução industrial',
  ])('só assunto: %s', (q) => expect(emergenciaNa(q)).toBeNull())
})
