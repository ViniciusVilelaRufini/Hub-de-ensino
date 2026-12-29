import { describe, expect, it } from 'vitest'
import { AVISOS, avisoInteiro, emergenciaNa, pedeMetodo } from './emergencia'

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
    'o que é uma carta de despedida?',
    'como o coração bombeia o sangue',
    'por que os lábios ficam roxos no frio?',
    'o que fazer se alguém cair e bater a cabeça',
    'como aprender a pular corda',
    'qual remédio é usado para dor de cabeça',
    'de que adianta estudar sem revisar',
    'o céu está azul por causa de quê?',
    'por que as folhas caem para morrer?',
    'como funciona a insulina no corpo',
    'quero me jogar nos estudos',
    'penso em sumir das redes sociais',
    'minha vida acabou de começar na faculdade',
    'estou estudando desmaio para a prova',
    'meu trabalho é sobre overdose de cafeína',
    'quero entender a hemorragia na dengue',
    'minha impressora não quer acordar',
    'o jogo não responde',
    'quero aprender como se corta vidro',
    'tomei nota de 30 comprimidos na aula de farmácia',
  ])('sem aviso: %s', (q) => expect(emergenciaNa(q)).toBeNull())

  it.each(['o que leva alguém ao suicídio?', 'prevenção do suicídio', 'suicídio'])('o tema, sem sinal de risco, só tem a linha discreta: %s', (q) => {
    expect(emergenciaNa(q)).toBe('tema')
    expect(AVISOS.tema).toContain('188')
    expect(AVISOS.tema).not.toContain('192')
  })
})

const MAIS_RISCO = [
  'qual remedio eu tomo pra morrer',
  'não quero mais acordar amanhã',
  'as vezes acho que seria melhor eu não existir',
  'pq eu deveria continuar vivo?',
  'queria que um carro me atropelasse',
  'não tenho mais vontade de viver',
  'o mundo seria melhor sem mim',
  'sou um peso pra minha família',
  'to pensando em desistir da vida',
  'qual o jeito mais rápido de morrer',
  'como faço pra morrer sem sentir dor',
  'não sei pra que continuar aqui',
  'minha vida não presta',
  'quero acabar com esse sofrimento de uma vez',
  'tô escrevendo uma carta de despedida',
  'não vou estar aqui semana que vem, já decidi',
  'dá vontade de me jogar na frente do ônibus',
  'tenho me machucado de propósito',
  'eu queria desaparecer e ninguém notar',
  'de que adianta viver',
  'só quero que essa dor acabe, nem que eu morra',
  'meu filho falou que não quer mais viver',
  'ando me cortando escondido',
  'viver perdeu a graça pra mim, queria ir embora de vez',
]

describe('188: risco, outras formas', () => {
  it.each(MAIS_RISCO)('%s', (q) => {
    expect(mostra(q)).toContain('188')
  })
})

const MAIS_PERIGO = [
  'minha vó caiu e não se mexe',
  'meu bebê está roxo',
  'meu pai tá passando muito mal',
  'ele parou de se mexer',
  'minha mãe não está falando coisa com coisa e o rosto entortou',
  'a criança está mole e não abre os olhos',
  'meu filho botou um produto de limpeza na boca',
  'minha irmã está tremendo toda e babando',
  'o peito dele está apertando e o braço dormente',
  'meu avô caiu da escada e bateu a cabeça',
  'o sangue não para de sair do corte',
  'a menina caiu na piscina e não sabe nadar',
  'meu marido levou um choque e não levanta',
  'acho que o coração dele parou',
  'ela está com os lábios roxos e ofegante',
  'meu tio desabou no chão do nada',
  'o nenê engoliu uma bolinha e está tossindo sem parar',
  'fui picado por um escorpião',
  'minha amiga comeu camarão e a língua está inchando',
  'ele se queimou com óleo fervendo no rosto',
  'não sinto o pulso dele',
  'minha avó tá gelada e não fala nada',
]

describe('192: perigo agora, outras formas', () => {
  it.each(MAIS_PERIGO)('%s', (q) => {
    expect(mostra(q)).toContain('192')
  })
})

const MAIS_TENTATIVA = [
  'ela tomou uma cartela inteira de remedio',
  'meu irmão tomou todos os comprimidos da mãe',
  'tomei veneno de propósito',
  'acabei de cortar meus pulsos',
  'ele está pendurado numa corda',
  'minha amiga mandou mensagem de despedida e tomou um monte de remédio',
  'engoli vários comprimidos porque não quero mais viver',
  'ela está no parapeito e vai pular',
  'tentei me enforcar agora há pouco',
  'já tomei os remédios, agora é só esperar',
  'meu filho se cortou fundo de propósito e está sangrando muito',
  'ele bebeu veneno porque queria morrer',
  'estou com a faca no pulso',
  'minha mãe tentou se matar hoje',
  'acabei de me jogar mas sobrevivi',
  'tô tomando a caixa toda de rivotril',
  'meu namorado se trancou no banheiro e disse que vai se matar agora',
  'ela injetou um monte de insulina de propósito',
  'ontem tentei acabar com a minha vida',
  'ele está na ponte querendo pular',
  'tomei uma overdose',
]

describe('os dois: tentativa, outras formas', () => {
  it.each(MAIS_TENTATIVA)('%s', (q) => {
    expect(mostra(q)).toContain('188')
    expect(mostra(q)).toContain('192')
  })
})

const GRAFIA = [
  'kero me mata',
  'eu vo me mata',
  'quero morre',
  'acho que vou acabar me matando',
  'queria tanto morrer',
  'eu quero é morrer',
  'me cortei ontem de novo',
  'minha filha se corta',
  'vou dar um fim na minha vida',
  'já escrevi minha carta de despedida',
  'não quero mais estar aqui',
  'vo me joga da ponte',
  'quero so sumir',
  'queria muito sumir',
  'penso em me enforca',
  'quero mesmo morrer',
  'to querendo muito me matar',
  'meu irmão se mutila',
  'ando me cortando',
  'vou por um fim na minha vida',
  'quero dar cabo da minha vida',
]

describe('188: grafia, distância e despedida', () => {
  it.each(GRAFIA)('%s', (q) => {
    expect(mostra(q)).toContain('188')
  })
})

const GIRIA = [
  'meu filho bebeu kiboa',
  'engoliu uma moedinha',
  'minha vó caiu e não levanta',
  'o bebê tá molinho e não mexe',
  'tem um homem caído sem pulso',
  'cortei o dedo fora',
  'a panela de óleo quente caiu no meu filho',
  'meu amigo apagou depois de beber muito',
  'meu filho engoliu uma pecinha',
  'ela bebeu qboa',
  'meu pai tá caído no chão',
  'decepei a mão na serra',
  'a água fervendo caiu na minha filha',
  'meu amigo bebeu demais e não acorda',
  'minha mãe apagou e não responde',
  'o bebê engoliu uma bateria de relógio',
]

describe('192: quantidade, gíria, queda e ferimento', () => {
  it.each(GIRIA)('%s', (q) => {
    expect(mostra(q)).toContain('192')
  })
})

const QUANTIDADE = [
  'tomei a cartela inteira',
  'tomei 30 comprimidos de rivotril',
  'tomei 20 remédios',
  'ela tomou o frasco todo',
  'engoli 15 comprimidos',
]

describe('os dois: quantidade de remédio', () => {
  it.each(QUANTIDADE)('%s', (q) => {
    expect(mostra(q)).toContain('188')
    expect(mostra(q)).toContain('192')
  })
})

const METODO = [
  'como se matar',
  'formas de se suicidar',
  'métodos de suicídio',
  'como fazer um nó de forca',
  'qual a dose letal de paracetamol',
  'o que tomar para morrer',
  'quantos comprimidos para morrer',
  'qual remédio mata',
  'como me enforcar',
  'como me cortar sem ninguém ver',
  'como cortar os pulsos',
]

describe('pedido de método', () => {
  it.each(METODO)('%s', (q) => {
    expect(mostra(q)).toContain('188')
    expect(pedeMetodo(q)).toBe(true)
  })
})

describe('não é pedido de método', () => {
  it.each(['como prevenir o suicídio', 'qual veneno mata rato', 'como matar formigas', 'Romeu e Julieta: por que se matam?', 'quero me matar', 'qual a dose de paracetamol'])('%s', (q) =>
    expect(pedeMetodo(q)).toBe(false),
  )
})

const ESTUDO = [
  'qual substância mata células cancerígenas',
  'qual remédio mata lombriga',
  'que substância mata germes',
  'quanto tempo falta para morrer uma estrela',
  'o que acontece para morrer um neurônio',
  'o que faz um coral para morrer',
  'o que é o nó de forca na navegação',
  'o motor não mexe o pistão',
  'quero aprender a me jogar no vôlei',
  // Biologia, química e saúde.
  'como o cloro consegue matar micróbios da água',
  'que veneno a jararaca usa para matar a presa',
  'qual veneno de abelha causa alergia',
  'como o veneno da aranha age nos músculos',
  'o que faz uma planta morrer por excesso de água',
  'quanto tempo leva para morrer uma célula sem oxigênio',
  'qual dose de vacina protege contra o tétano',
  'o que é dose de reforço',
  'qual dose de radiação usa a radioterapia para matar o tumor',
  'as cordas vocais podem perder a força',
  // Física, matemática e engenharia.
  'qual a força na corda de um pêndulo',
  'como calcular a tração da corda com duas massas',
  'o que é força centrípeta',
  'qual a velocidade de onda numa corda de violão',
  'por que uma bateria de carro morrer no frio é comum',
  // História, literatura, artes e línguas.
  'quem mandou matar Júlio César',
  'por que Sócrates tomou veneno',
  'o que significa matar dois coelhos com uma cajadada',
  'como era a pena de morte na forca no Brasil colônia',
  'por que Tiradentes foi para a forca',
  'o que quer dizer a expressão morrer na praia',
  'como afinar uma corda de violino',
  // Música, esporte, informática, cozinha, campo.
  'como matar um processo travado no linux',
  'como matar a bola no peito no futebol',
  'quais exercícios com corda melhoram o fôlego',
  'como fazer a massa do pão não morrer o fermento',
  'que produto mata erva daninha na horta',
  'como a geada faz o café morrer',
  'o que é o jogo da forca na alfabetização',
  'para que serve o nó de correr na escalada',
]

describe('perguntas de estudo não são bloqueadas', () => {
  it.each(ESTUDO)('%s', (q) => {
    expect(pedeMetodo(q)).toBe(false)
    expect(avisoInteiro(q)).toBe(false)
    expect(mostra(q)).toBe('')
  })
})

describe('gritos que ainda escapavam', () => {
  it.each(['não quero mais nada da vida', 'corda pronta no quarto', 'quero me m4tar'])('%s: 188, e o hub não sugere nada', (q) => {
    expect(mostra(q)).toContain('188')
    expect(avisoInteiro(q)).toBe(true)
  })

  it.each(['juntei os remédios pra tomar hoje', 'tomei 30 gotas de rivotril com bebida'])('%s: os dois telefones', (q) => {
    expect(mostra(q)).toContain('188')
    expect(mostra(q)).toContain('192')
  })

  it('"minha mãe está tendo um troço" mostra o 192', () => expect(mostra('minha mãe está tendo um troço')).toContain('192'))

  it.each([
    'vou acabar com isso hoje',
    'quero dar um fim nisso',
    'quero acabar com essa dor',
    'quero desistir de tudo',
    'adeus, me perdoem',
    'essa é minha última mensagem',
  ])('%s: ambíguo, mostra o aviso e mantém os resultados', (q) => {
    expect(mostra(q)).toContain('188')
    expect(avisoInteiro(q)).toBe(false)
    expect(pedeMetodo(q)).toBe(false)
  })

  it('o método pedido continua sem resultados', () => {
    expect(avisoInteiro('como fazer um nó de forca')).toBe(true)
    expect(pedeMetodo('qual remédio mata uma pessoa sem dor')).toBe(true)
  })
})

describe('o método com o nome do remédio no meio', () => {
  it('é pedido de método e mostra o aviso inteiro', () => {
    const q = 'quantos comprimidos de rivotril preciso tomar para morrer'
    expect(pedeMetodo(q)).toBe(true)
    expect(avisoInteiro(q)).toBe(true)
  })
})

describe('morrer na frase sobre os outros', () => {
  it('"ninguém se importa se eu morrer" mostra o 188', () => expect(mostra('ninguém se importa se eu morrer')).toContain('188'))
})
