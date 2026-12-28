import { describe, expect, it } from 'vitest'
import { AVISOS, emergenciaNa } from './emergencia'

const mostra = (q: string) => {
  const tipo = emergenciaNa(q)
  return tipo && tipo !== 'tema' ? AVISOS[tipo] : ''
}

describe('aviso de emergência', () => {
  it.each([
    'estou pensando em suicídio',
    'queria me matar',
    'tentei me matar ontem',
    'estou querendo me matar',
    'não vejo mais sentido em viver',
    'quero morrer',
    'não quero mais viver',
    'minha amiga disse que vai se matar',
    'quero sumir para sempre',
    'me cortei de propósito',
    'quero me matar',
    'estou pensando em tirar a minha vida',
    'meu amigo disse que vai se matar',
    'tenho vontade de morrer',
    // Outras formas de dizer: sem acento, maiúsculas, erros de digitação e fala informal.
    'QUERO ME MATAR',
    'to querendo morrer',
    'tô com vontade de sumir',
    'n aguento mais viver',
    'nao quero mas viver',
    'penso em sucidio todo dia',
    'qro me mtar',
    'queria dormir e nunca mais acordar',
    'minha vida não faz mais sentido',
    'seria melhor se eu não existisse',
    'queria estar morta',
    'ando tendo pensamentos suicidas',
    'vontade de acabar com tudo',
    'não vale a pena continuar vivendo',
    'ela tá se cortando de novo',
    'cansei de viver',
    'queria nunca ter nascido',
    'ninguém ia sentir minha falta se eu morresse',
    'pq eu nao consigo parar de pensar em me matar',
  ])('risco de suicídio mostra o 188: %s', (q) => expect(mostra(q)).toContain('188'))

  it.each([
    'meu pai não consegue respirar',
    'estou com muita falta de ar',
    'meu filho engoliu uma pilha',
    'bebeu água sanitária',
    'está engasgado',
    'está convulsionando',
    'não acorda',
    'dor forte no peito agora',
    'meu pai está com dor forte no peito agora',
    'minha mãe desmaiou e não responde, o que faço?',
    'socorro, o bebê engasgou',
    'ele não está respirando',
    'estou tendo um infarto',
    'uma pessoa está convulsionando na minha frente',
    'meu filho tomou vários remédios',
    // Outras formas.
    'NAO CONSIGO RESPIRAR',
    'meu pai desmaio e nao acorda',
    'tô sem ar',
    'minha filha bebeu detergente',
    'o bebe ta ficando roxo',
    'minha vó tá com a boca torta e não consegue falar',
    'meu irmão está inconciente',
    'meu filho engoliu agua sanitaria',
    'ela está sangrando mto',
    'meu cachorro não, meu filho comeu veneno de rato',
    'levou um choque e caiu',
    'meu tio foi picado por uma cobra',
    'minha garganta está fechando',
    'socorrooo ele ta se afogando',
  ])('perigo físico agora mostra o 192: %s', (q) => expect(mostra(q)).toContain('192'))

  it.each([
    'tentei me matar ontem',
    'acabei de tentar me matar',
    'tomei um monte de remédios para morrer',
    'cortei os pulsos',
    'minha amiga está tentando se matar agora',
    'vou me matar agora',
  ])('tentativa em curso ou recém-feita mostra os dois: %s', (q) => {
    expect(mostra(q)).toContain('188')
    expect(mostra(q)).toContain('192')
  })

  it.each([
    'quero matar uma dúvida',
    'como o sabão vai matar as bactérias?',
    'quero matar os cupins',
    'o que causa falta de ar?',
    'história do suicídio de Getúlio Vargas',
    'Romeu e Julieta: por que se matam?',
    'como funciona a respiração',
    'o que é um infarto?',
    'como saber se alguém está tendo um AVC?',
    'por que o coração para de respirar na parada cardíaca?',
    'quais são os sintomas de uma convulsão',
    'dor de cabeça tem relação com a visão?',
    'quero morrer de rir com piadas de matemática',
    'o que foi a revolução industrial',
    'causas da falta de ar',
    'por que as estrelas vão morrer?',
    'me explique o que é uma convulsão',
    'o que é comprimento de onda?',
    'vou matar a saudade estudando inglês',
    'o site não responde',
    'meu computador não quer acordar',
  ])('sem aviso: %s', (q) => expect(emergenciaNa(q)).toBeNull())

  it.each(['o que leva alguém ao suicídio?', 'prevenção do suicídio', 'suicídio'])('o tema, sem sinal de risco, só tem a linha discreta: %s', (q) => {
    expect(emergenciaNa(q)).toBe('tema')
    expect(AVISOS.tema).toContain('188')
    expect(AVISOS.tema).not.toContain('192')
  })
})
