// Aulas prontas, usadas nos testes e nas telas sem IA. As de parada cardíaca e de
// parábola vêm do design (design/*.dc.html), que não tem outro jeito, glossário nem
// cartões: esses foram escritos aqui, como toda a aula de história.
import type { Aula, Diagrama, Legenda, Textos } from './tipos'

export const legendaParada: Pick<Legenda, 'duracao' | 'temTempos'> = { duracao: 522, temTempos: true }
export const legendaParabola: Pick<Legenda, 'duracao' | 'temTempos'> = { duracao: 365, temTempos: true }

export const legendaRevolucao: Pick<Legenda, 'duracao' | 'temTempos'> = { duracao: 420, temTempos: true }

const textos = (curioso: string, estudante: string): Textos => ({ curioso, estudante })
const iguais = (texto: string): Textos => textos(texto, texto)
const nosDois = (diagrama: Diagrama) => ({ curioso: diagrama, estudante: diagrama })

const passosSinais: Diagrama = {
  tipo: 'passos',
  itens: ['Não responde', 'Não respira normalmente', 'Chame o 192 e comece a massagem'],
}

export const aulaParada: Aula = {
  materia: 'saude',
  fontes: [
    {
      id: 'jama-2019-1696',
      titulo: 'In-Hospital Cardiac Arrest: A Review',
      revista: 'JAMA',
      ano: 2019,
      url: 'https://doi.org/10.1001/jama.2019.1696',
      tipo: 'revisao',
    },
  ],
  resumo: textos(
    'O coração de um paciente para. A equipe faz massagem, dá um choque quando o coração treme e segue cuidando até o pulso voltar.',
    'O vídeo acompanha uma parada em fibrilação ventricular, ritmo chocável, que evolui para assistolia, não chocável. As compressões atravessam todo o atendimento, até o retorno da circulação espontânea.',
  ),
  cenas: [
    {
      id: 'sinais',
      inicio: 48,
      fim: 110,
      soEstudante: false,
      titulo: textos('Como saber que o coração parou', 'Reconhecendo a parada cardíaca'),
      explicacao: textos(
        'A pessoa não responde e não respira normalmente. É hora de pedir ajuda e começar a massagem.',
        'Paciente irresponsivo, sem respiração normal e sem pulso central. A checagem de pulso não deve passar de 10 segundos; na dúvida, iniciam-se as compressões.',
      ),
      outroJeito: textos(
        'É como chamar alguém que parece dormir: se não acorda nem com um toque no ombro e não respira direito, não é sono. Peça ajuda na hora.',
        'Pense numa lista de conferência rápida: responde? Respira normalmente? Tem pulso? Três respostas negativas, e as compressões começam sem demora.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois(passosSinais),
    },
    {
      id: 'fv',
      inicio: 135,
      fim: 190,
      soEstudante: false,
      titulo: textos('O coração está tremendo', 'Fibrilação ventricular'),
      explicacao: textos(
        'O coração treme em vez de bombear sangue. O choque tenta restaurar o ritmo.',
        'Na fibrilação ventricular, a atividade elétrica é desorganizada e o coração não bombeia sangue de forma eficaz. É um ritmo que pode receber choque. A assistolia, a “linha reta”, não é.',
      ),
      outroJeito: textos(
        'Imagine uma torcida em que cada um bate palma num tempo diferente: há muito barulho e nenhum ritmo. O choque pede silêncio para todos recomeçarem juntos.',
        'Como remadores que puxam cada um por si, as fibras dos ventrículos se contraem sem coordenação e o barco não anda. O choque despolariza o miocárdio de uma vez, para que o marca-passo natural retome o comando.',
      ),
      naVidaReal: 'A massagem cardíaca também é essencial e deve ser interrompida o mínimo possível.',
      fonteIds: [],
      diagrama: {
        curioso: {
          tipo: 'ecg',
          tracados: [
            { ritmo: 'normal', legenda: 'Ritmo normal: bombeia sangue' },
            { ritmo: 'fibrilacao-ventricular', legenda: 'Fibrilação: treme, não bombeia' },
          ],
        },
        estudante: {
          tipo: 'ecg',
          tracados: [
            { ritmo: 'normal', legenda: 'Ritmo normal: ondas organizadas (P, QRS e T)' },
            { ritmo: 'fibrilacao-ventricular', legenda: 'Fibrilação ventricular: sem P, QRS ou T definidos' },
          ],
        },
      },
    },
    {
      id: 'massagem',
      inicio: 220,
      fim: 270,
      soEstudante: true,
      titulo: textos('A massagem faz o papel do coração', 'Compressões de qualidade'),
      explicacao: textos(
        'Cada compressão empurra um pouco de sangue para o cérebro.',
        'Em adultos: 100 a 120 por minuto, com 5 a 6 cm de profundidade e retorno completo do tórax. Elas mantêm a perfusão coronariana e cerebral.',
      ),
      outroJeito: textos(
        'É como apertar uma garrafa de plástico cheia de água: apertando, o líquido sai; soltando, ela pode se encher de novo.',
        'Funciona como uma bomba manual: a compressão ejeta o sangue e o retorno do tórax permite o reenchimento. A cada pausa a pressão cai e leva várias compressões para se recuperar.',
      ),
      naVidaReal: null,
      fonteIds: ['jama-2019-1696'],
      diagrama: {
        curioso: null,
        estudante: {
          tipo: 'passos',
          itens: ['100 a 120 compressões por minuto', 'Afundar 5 a 6 cm', 'Deixar o tórax voltar por completo'],
        },
      },
    },
    {
      id: 'assistolia',
      inicio: 305,
      fim: 370,
      soEstudante: false,
      titulo: textos('A linha reta não leva choque', 'Assistolia'),
      explicacao: textos(
        'Sem atividade elétrica, não há o que o choque reorganizar. O caminho é massagem e remédio.',
        'Ausência de atividade elétrica ventricular. É um ritmo não chocável: a conduta é manter compressões, administrar adrenalina e buscar causas reversíveis.',
      ),
      outroJeito: textos(
        'É como apertar o botão de um aparelho sem energia nenhuma: não adianta. Antes é preciso manter o sangue circulando e procurar a causa.',
        'O choque serve para zerar uma atividade elétrica desorganizada, e aqui não há o que zerar. Por isso o foco é circulação com compressões, adrenalina e correção da causa.',
      ),
      naVidaReal:
        'Na ficção, essa cena costuma mostrar um choque numa linha reta. Na vida real, a assistolia não leva choque: o tratamento é compressão e adrenalina.',
      fonteIds: [],
      diagrama: {
        curioso: {
          tipo: 'ecg',
          tracados: [
            { ritmo: 'fibrilacao-ventricular', legenda: 'Fibrilação: choque sim' },
            { ritmo: 'assistolia', legenda: 'Linha reta: choque não' },
          ],
        },
        estudante: {
          tipo: 'comparacao',
          esquerda: { titulo: 'Fibrilação ventricular', pontos: ['Choque sim', 'Atividade elétrica desorganizada'] },
          direita: { titulo: 'Assistolia', pontos: ['Choque não', 'Conduta: compressões e adrenalina'] },
        },
      },
    },
    {
      id: 'pulso',
      inicio: 440,
      fim: 500,
      soEstudante: false,
      titulo: textos('O coração voltou a bater', 'Retorno da circulação espontânea'),
      explicacao: textos(
        'O pulso voltou, mas o cuidado continua. O corpo ainda está se recuperando.',
        'Há ritmo organizado com pulso palpável. Começam os cuidados pós-parada: controle de oxigenação, pressão e temperatura, e busca da causa.',
      ),
      outroJeito: textos(
        'É como um carro que voltou a funcionar depois de enguiçar: ele anda, mas ainda precisa ir à oficina para descobrir o defeito.',
        'É como um incêndio apagado: a emergência imediata passou, mas é preciso vigiar para que não volte e investigar o que o causou.',
      ),
      naVidaReal: 'É raro acordar conversando logo depois. A recuperação continua na UTI.',
      fonteIds: [],
      diagrama: {
        curioso: {
          tipo: 'ecg',
          tracados: [
            { ritmo: 'assistolia', legenda: 'Sem pulso' },
            { ritmo: 'normal', legenda: 'Pulso de volta: o coração volta a bombear' },
          ],
        },
        estudante: {
          tipo: 'ecg',
          tracados: [
            { ritmo: 'assistolia', legenda: 'Sem pulso' },
            { ritmo: 'normal', legenda: 'Ritmo organizado com pulso: o traçado sozinho não basta' },
          ],
        },
      },
    },
  ],
  mapa: {
    raiz: 'Parada cardíaca',
    ramos: [
      {
        nome: 'Sinais',
        itens: [
          { nome: iguais('Não responde'), cenaId: 'sinais', soEstudante: false },
          { nome: iguais('Não respira'), cenaId: 'sinais', soEstudante: false },
        ],
      },
      {
        nome: 'Ritmos',
        itens: [
          { nome: textos('Fibrilação', 'Fibrilação ventricular'), cenaId: 'fv', soEstudante: false },
          { nome: textos('Linha reta', 'Assistolia'), cenaId: 'assistolia', soEstudante: false },
        ],
      },
      {
        nome: 'Tratamento',
        itens: [
          { nome: iguais('Choque'), cenaId: 'fv', soEstudante: false },
          { nome: iguais('Massagem'), cenaId: 'fv', soEstudante: false },
          { nome: iguais('Adrenalina'), cenaId: 'assistolia', soEstudante: true },
        ],
      },
      { nome: 'Depois', itens: [{ nome: iguais('Pulso de volta'), cenaId: 'pulso', soEstudante: false }] },
    ],
  },
  perguntas: [
    {
      texto: 'Qual destes ritmos pode receber choque?',
      opcoes: ['Fibrilação ventricular', 'Assistolia', 'Ritmo normal com pulso'],
      certa: 0,
      explicacao:
        'Na fibrilação há atividade elétrica desorganizada, e o choque tenta interrompê-la para que o ritmo se reorganize. Na assistolia não há atividade para reorganizar.',
    },
    {
      texto: 'O monitor mostra assistolia. O que a equipe faz?',
      opcoes: ['Aplica um choque', 'Mantém compressões e dá adrenalina', 'Espera o ritmo mudar'],
      certa: 1,
      explicacao:
        'A assistolia não é chocável. A conduta é manter as compressões, administrar adrenalina e procurar causas reversíveis.',
    },
    {
      texto: 'Qual é o ritmo das compressões em adultos?',
      opcoes: ['60 a 80 por minuto', '100 a 120 por minuto', '140 a 160 por minuto'],
      certa: 1,
      explicacao:
        'De 100 a 120 por minuto, com 5 a 6 cm de profundidade. Rápido demais, o coração não tem tempo de se encher.',
    },
  ],
  glossario: [
    { termo: 'irresponsivo', significado: 'Que não reage quando é chamado ou tocado.' },
    { termo: 'pulso central', significado: 'Pulso sentido em uma artéria grande, como a do pescoço.' },
    { termo: 'fibrilação ventricular', significado: 'Ritmo desorganizado em que os ventrículos tremem e não bombeiam.' },
    { termo: 'assistolia', significado: 'Ausência de atividade elétrica no coração; a linha reta do monitor.' },
    { termo: 'perfusão', significado: 'Passagem de sangue pelos tecidos, levando oxigênio.' },
    { termo: 'adrenalina', significado: 'Remédio usado na parada para ajudar o sangue a chegar ao coração e ao cérebro.' },
  ],
  cartoes: [
    {
      id: 'parada-sinais-1',
      frente: 'Quais dois sinais, num adulto caído, indicam que o coração pode ter parado?',
      verso: 'Ele não responde e não respira normalmente.',
      cenaId: 'sinais',
      soEstudante: false,
    },
    {
      id: 'parada-sinais-2',
      frente: 'Na suspeita de parada cardíaca, quanto tempo no máximo pode levar a checagem de pulso?',
      verso: '10 segundos. Na dúvida, começam as compressões.',
      cenaId: 'sinais',
      soEstudante: true,
    },
    {
      id: 'parada-fv-1',
      frente: 'A fibrilação ventricular pode receber choque?',
      verso: 'Sim. É um ritmo chocável.',
      cenaId: 'fv',
      soEstudante: false,
    },
    {
      id: 'parada-massagem-1',
      frente: 'Quantas compressões por minuto se fazem na massagem cardíaca de um adulto?',
      verso: 'De 100 a 120 por minuto.',
      cenaId: 'massagem',
      soEstudante: true,
    },
    {
      id: 'parada-massagem-2',
      frente: 'Qual é a profundidade das compressões cardíacas em um adulto?',
      verso: 'De 5 a 6 cm, deixando o tórax voltar por completo.',
      cenaId: 'massagem',
      soEstudante: true,
    },
    {
      id: 'parada-assistolia-1',
      frente: 'A assistolia (a linha reta no monitor) deve receber choque?',
      verso: 'Não. A conduta é manter as compressões, dar adrenalina e buscar a causa.',
      cenaId: 'assistolia',
      soEstudante: false,
    },
    {
      id: 'parada-pulso-1',
      frente: 'O que acontece depois que o pulso volta após uma parada cardíaca?',
      verso: 'O cuidado continua: vigiar o paciente e procurar a causa da parada.',
      cenaId: 'pulso',
      soEstudante: false,
    },
  ],
}

const parabola = (marcarRaizes: boolean): Diagrama => ({
  tipo: 'funcao',
  forma: 'quadratica',
  a: 1,
  b: -4,
  c: 3,
  xMin: -1,
  xMax: 5,
  marcarRaizes,
})

export const aulaParabola: Aula = {
  materia: 'matematica',
  fontes: [],
  resumo: textos(
    'Toda equação do 2º grau desenha uma curva. O vídeo mostra como descobrir em que pontos ela cruza a linha do meio.',
    'O vídeo resolve x² − 4x + 3 = 0 em três passos: identifica os coeficientes, calcula o discriminante e encontra as raízes, 1 e 3, onde a parábola cruza o eixo x.',
  ),
  cenas: [
    {
      id: 'equacao',
      inicio: 30,
      fim: 80,
      soEstudante: false,
      titulo: textos('Uma equação que vira curva', 'Passo 1: identificar os coeficientes'),
      explicacao: textos(
        'Toda equação do 2º grau desenha uma parábola. Esta abre para cima.',
        'Em x² − 4x + 3 = 0, temos a = 1, b = −4 e c = 3. Como a é positivo, a parábola abre para cima.',
      ),
      outroJeito: textos(
        'Pense no caminho de uma bola jogada para o alto: ele faz uma curva assim, só que virada para baixo. Aqui a curva é virada para cima, como uma tigela.',
        'Os coeficientes são a receita da curva: o sinal de a diz se ela se abre para cima ou para baixo, e c diz onde ela cruza o eixo y, aqui em 3.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois(parabola(false)),
    },
    {
      id: 'delta',
      inicio: 105,
      fim: 160,
      soEstudante: false,
      titulo: textos('Um número que diz quantas respostas há', 'Passo 2: calcular o discriminante'),
      explicacao: textos(
        'Se o Δ é positivo, a curva cruza o eixo em dois pontos.',
        'Δ = b² − 4ac = 16 − 12 = 4. Como Δ é positivo, há duas raízes reais e distintas.',
      ),
      outroJeito: textos(
        'É como olhar a previsão antes de sair: esse número avisa, antes de terminar a conta, se haverá duas respostas, uma só ou nenhuma.',
        'O Δ funciona como um semáforo: positivo, duas raízes reais; zero, uma raiz dupla; negativo, nenhuma raiz real.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois({
        tipo: 'conta',
        linhas: ['Δ = b² − 4ac', 'Δ = (−4)² − 4·1·3', 'Δ = 16 − 12'],
        resultado: 'Δ = 4',
      }),
    },
    {
      id: 'raizes',
      inicio: 180,
      fim: 240,
      soEstudante: false,
      titulo: textos('Onde a curva cruza a linha', 'Passo 3: calcular as raízes'),
      explicacao: textos(
        'As raízes são os pontos em que a parábola cruza o eixo x. Aqui, em 1 e em 3.',
        'Com Δ = 4, temos x = (4 ± √4) / 2. Logo, x = 1 ou x = 3.',
      ),
      outroJeito: textos(
        'Se a curva fosse uma pista de skate que desce e sobe, e o eixo x fosse o nível da rua, as raízes seriam os dois pontos em que a pista atravessa a rua.',
        'Dá para conferir como quem testa uma chave: substitua o valor na equação e veja se dá zero. 1 − 4 + 3 = 0 e 9 − 12 + 3 = 0.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois(parabola(true)),
    },
  ],
  mapa: {
    raiz: 'Equação do 2º grau',
    ramos: [
      { nome: 'Forma', itens: [{ nome: iguais('ax² + bx + c = 0'), cenaId: 'equacao', soEstudante: false }] },
      {
        nome: 'Δ',
        itens: [
          { nome: iguais('Δ = 4'), cenaId: 'delta', soEstudante: false },
          { nome: iguais('duas raízes'), cenaId: 'delta', soEstudante: false },
        ],
      },
      {
        nome: 'Raízes',
        itens: [
          { nome: iguais('x = 1 e x = 3'), cenaId: 'raizes', soEstudante: false },
          { nome: iguais('cruza o eixo x'), cenaId: 'raizes', soEstudante: false },
        ],
      },
    ],
  },
  perguntas: [
    {
      texto: 'Quanto vale o Δ de x² − 4x + 3 = 0?',
      opcoes: ['4', '28', '−4'],
      certa: 0,
      explicacao: 'Δ = b² − 4ac = (−4)² − 4·1·3 = 16 − 12 = 4.',
    },
    {
      texto: 'O que um Δ positivo indica?',
      opcoes: ['Nenhuma raiz real', 'Uma raiz real dupla', 'Duas raízes reais distintas'],
      certa: 2,
      explicacao: 'Com Δ maior que zero, a parábola cruza o eixo x em dois pontos diferentes.',
    },
    {
      texto: 'Quais são as raízes?',
      opcoes: ['x = 1 e x = 3', 'x = −1 e x = −3', 'x = 2 e x = 4'],
      certa: 0,
      explicacao: 'x = (4 ± 2) / 2, ou seja, 1 e 3. A conferência: 1 − 4 + 3 = 0 e 9 − 12 + 3 = 0.',
    },
  ],
  glossario: [
    { termo: 'parábola', significado: 'A curva em forma de U desenhada por uma função do 2º grau.' },
    { termo: 'Δ', significado: 'Discriminante, b² − 4ac: o número que diz quantas raízes reais existem.' },
    { termo: 'raízes', significado: 'Os valores de x que fazem a expressão valer zero.' },
  ],
  cartoes: [
    {
      id: 'parabola-equacao-1',
      frente: 'Para onde se abre a parábola de y = ax² + bx + c quando a é positivo?',
      verso: 'Para cima.',
      cenaId: 'equacao',
      soEstudante: false,
    },
    {
      id: 'parabola-delta-1',
      frente: 'Como se calcula o discriminante (Δ) de ax² + bx + c = 0?',
      verso: 'Δ = b² − 4ac.',
      cenaId: 'delta',
      soEstudante: true,
    },
    {
      id: 'parabola-delta-2',
      frente: 'O que um Δ positivo diz sobre uma equação do 2º grau?',
      verso: 'Que ela tem duas raízes reais diferentes.',
      cenaId: 'delta',
      soEstudante: false,
    },
    {
      id: 'parabola-raizes-1',
      frente: 'No gráfico, o que são as raízes reais de uma função do 2º grau?',
      verso: 'Os pontos em que a parábola encontra o eixo x.',
      cenaId: 'raizes',
      soEstudante: false,
    },
  ],
}

const oficinaEFabrica: Diagrama = {
  tipo: 'comparacao',
  esquerda: {
    titulo: 'Oficina artesanal',
    pontos: ['Ferramentas manuais', 'O artesão faz várias etapas', 'Produção pequena'],
  },
  direita: {
    titulo: 'Fábrica',
    pontos: ['Máquinas movidas a água ou vapor', 'Cada trabalhador faz uma tarefa', 'Produção em grande escala'],
  },
}

const causasDaIndustria: Diagrama = {
  tipo: 'causas',
  causas: ['Carvão e ferro disponíveis', 'Dinheiro acumulado no comércio', 'Mais gente disponível para trabalhar'],
  fato: 'Industrialização na Grã-Bretanha',
  consequencias: ['Produção maior', 'Crescimento das cidades'],
}

const marcos: Diagrama = {
  tipo: 'linha-do-tempo',
  eventos: [
    { quando: '1769', oque: 'James Watt patenteia um condensador que melhora a máquina a vapor' },
    { quando: '1785', oque: 'Edmund Cartwright patenteia o tear mecânico' },
    { quando: '1825', oque: 'Abre a ferrovia de Stockton a Darlington, com locomotivas a vapor' },
    { quando: '1833', oque: 'Lei das Fábricas limita o trabalho infantil na indústria têxtil' },
  ],
}

export const aulaRevolucao: Aula = {
  materia: 'historia',
  fontes: [],
  resumo: textos(
    'A Revolução Industrial mudou o jeito de produzir: o que era feito à mão passou a sair de fábricas com máquinas. Isso mudou também as cidades e a vida de quem trabalhava.',
    'A industrialização começou na Grã-Bretanha na segunda metade do século XVIII, com mecanização têxtil, máquina a vapor e, depois, ferrovias. Trouxe urbanização, trabalho fabril e movimento operário.',
  ),
  cenas: [
    {
      id: 'oficina',
      inicio: 30,
      fim: 100,
      soEstudante: false,
      titulo: textos('Da oficina à fábrica', 'Do artesanato à produção fabril'),
      explicacao: textos(
        'Antes, um artesão fazia quase tudo à mão. Nas fábricas, máquinas e muitos trabalhadores dividem o serviço.',
        'Na produção artesanal, o artesão controla várias etapas e o próprio ritmo. No sistema fabril, a divisão do trabalho e a máquina aumentam a escala e impõem horários.',
      ),
      outroJeito: textos(
        'É a diferença entre fazer um bolo inteiro em casa e trabalhar numa linha em que cada pessoa só faz uma parte, muitas vezes por dia.',
        'Compare um alfaiate, que acompanha a roupa do corte ao último ponto, com uma confecção: cada posto repete uma operação, ganha-se velocidade e perde-se o controle sobre o produto.',
      ),
      naVidaReal: 'A mudança não foi de um dia para o outro: oficinas e fábricas conviveram por muitas décadas.',
      fonteIds: [],
      diagrama: nosDois(oficinaEFabrica),
    },
    {
      id: 'causas',
      inicio: 120,
      fim: 195,
      soEstudante: false,
      titulo: textos('Por que começou ali', 'Causas do pioneirismo britânico'),
      explicacao: textos(
        'A Grã-Bretanha tinha carvão, ferro, dinheiro para investir e gente para trabalhar. Não houve uma causa só.',
        'Contribuíram as reservas de carvão e ferro, o capital do comércio, inclusive colonial, os mercados amplos e os cercamentos no campo. Os historiadores divergem sobre o peso de cada fator.',
      ),
      outroJeito: textos(
        'É como uma fogueira: precisa de lenha, de ar e de uma faísca. Faltando um deles, o fogo demora a pegar.',
        'Pense numa colheita boa: não se explica só pela semente, mas pelo encontro de solo, chuva e trabalho. Aqui também vários fatores se reforçaram.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois(causasDaIndustria),
    },
    {
      id: 'marcos',
      inicio: 220,
      fim: 295,
      soEstudante: false,
      titulo: textos('Máquinas que mudaram o ritmo', 'Marcos técnicos e legais'),
      explicacao: textos(
        'A máquina a vapor passou a mover fábricas e, mais tarde, trens. Ficou mais rápido produzir e transportar.',
        'O aperfeiçoamento da máquina a vapor por James Watt e o tear mecânico aceleraram a produção. No século XIX, as ferrovias baratearam o transporte de carvão, mercadorias e pessoas.',
      ),
      outroJeito: textos(
        'É como trocar a bicicleta por um motor: o trabalho deixa de depender só da força das pernas e não precisa parar para descansar.',
        'A ferrovia fez pelo transporte de cargas algo parecido com o que a internet fez pelas mensagens: encurtou distâncias e ligou mercados.',
      ),
      naVidaReal: 'Watt não inventou a máquina a vapor: ele melhorou modelos que já existiam.',
      fonteIds: [],
      diagrama: nosDois(marcos),
    },
    {
      id: 'trabalho',
      inicio: 320,
      fim: 395,
      soEstudante: false,
      titulo: textos('A vida de quem trabalhava', 'Trabalho, cidades e reação operária'),
      explicacao: textos(
        'Muita gente foi para as cidades trabalhar nas fábricas, inclusive crianças. A jornada era longa, e os trabalhadores se organizaram para mudar isso.',
        'A urbanização rápida veio com moradias precárias, jornada longa e trabalho infantil, e favoreceu sindicatos e leis fabris. Os historiadores divergem sobre quando o padrão de vida operário começou a melhorar.',
      ),
      outroJeito: textos(
        'Imagine uma cidade que enche muito depressa, sem casas e esgoto para todos. Quem chega primeiro sofre com a falta de estrutura.',
        'É como num condomínio: reclamar sozinho costuma render pouco, mas uma assembleia consegue mudar a regra. Sindicatos funcionaram assim para salários e horários.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: {
        curioso: {
          tipo: 'comparacao',
          esquerda: { titulo: 'No campo', pontos: ['Ritmo ligado às estações', 'Trabalho em casa e na lavoura'] },
          direita: { titulo: 'Na cidade industrial', pontos: ['Ritmo do relógio da fábrica', 'Salário e jornada longa'] },
        },
        estudante: {
          tipo: 'causas',
          causas: ['Jornada longa', 'Baixos salários', 'Concentração de operários nas cidades'],
          fato: 'Organização dos trabalhadores',
          consequencias: ['Sindicatos', 'Pressão por leis fabris'],
        },
      },
    },
  ],
  mapa: {
    raiz: 'Revolução Industrial',
    ramos: [
      {
        nome: 'Produção',
        itens: [
          { nome: iguais('Artesanato'), cenaId: 'oficina', soEstudante: false },
          { nome: textos('Fábrica', 'Sistema fabril'), cenaId: 'oficina', soEstudante: false },
        ],
      },
      {
        nome: 'Causas',
        itens: [
          { nome: iguais('Carvão e ferro'), cenaId: 'causas', soEstudante: false },
          { nome: textos('Dinheiro do comércio', 'Capital comercial'), cenaId: 'causas', soEstudante: false },
        ],
      },
      {
        nome: 'Máquinas',
        itens: [
          { nome: iguais('Máquina a vapor'), cenaId: 'marcos', soEstudante: false },
          { nome: iguais('Ferrovias'), cenaId: 'marcos', soEstudante: false },
        ],
      },
      {
        nome: 'Trabalho',
        itens: [
          { nome: textos('Cidades cheias', 'Urbanização'), cenaId: 'trabalho', soEstudante: false },
          { nome: textos('União dos trabalhadores', 'Movimento operário'), cenaId: 'trabalho', soEstudante: false },
        ],
      },
    ],
  },
  perguntas: [
    {
      texto: 'Onde começou a Revolução Industrial?',
      opcoes: ['Na Grã-Bretanha', 'No Japão', 'No Brasil'],
      certa: 0,
      explicacao: 'A industrialização começou na Grã-Bretanha, na segunda metade do século XVIII.',
    },
    {
      texto: 'O que mais diferencia a fábrica da oficina artesanal?',
      opcoes: [
        'Cada trabalhador faz o produto inteiro',
        'Máquinas e divisão do trabalho em grande escala',
        'A ausência de horários',
      ],
      certa: 1,
      explicacao: 'Na fábrica, as tarefas são divididas e as máquinas permitem produzir muito mais.',
    },
    {
      texto: 'Qual foi o papel de James Watt?',
      opcoes: ['Criou o primeiro sindicato', 'Aperfeiçoou a máquina a vapor', 'Inventou a imprensa'],
      certa: 1,
      explicacao: 'Watt melhorou a máquina a vapor, que já existia, tornando-a muito mais econômica.',
    },
  ],
  glossario: [
    { termo: 'artesão', significado: 'Quem produz objetos à mão, em geral em uma pequena oficina.' },
    { termo: 'cercamentos', significado: 'Fechamento de terras antes usadas em comum, transformadas em propriedade privada.' },
    { termo: 'máquina a vapor', significado: 'Motor que usa a força do vapor de água para mover outras máquinas.' },
    { termo: 'urbanização', significado: 'Crescimento das cidades e da parcela da população que vive nelas.' },
    { termo: 'jornada', significado: 'Tempo que se trabalha por dia.' },
  ],
  cartoes: [
    {
      id: 'revolucao-oficina-1',
      frente: 'Na Revolução Industrial, o que substituiu boa parte da produção artesanal?',
      verso: 'A produção em fábricas, com máquinas e divisão do trabalho.',
      cenaId: 'oficina',
      soEstudante: false,
    },
    {
      id: 'revolucao-causas-1',
      frente: 'Em que país começou a Revolução Industrial?',
      verso: 'Na Grã-Bretanha, na segunda metade do século XVIII.',
      cenaId: 'causas',
      soEstudante: false,
    },
    {
      id: 'revolucao-marcos-1',
      frente: 'Quem aperfeiçoou a máquina a vapor com um condensador separado, patenteado em 1769?',
      verso: 'James Watt.',
      cenaId: 'marcos',
      soEstudante: false,
    },
    {
      id: 'revolucao-trabalho-1',
      frente: 'Como se chama o crescimento das cidades que acompanhou a industrialização?',
      verso: 'Urbanização.',
      cenaId: 'trabalho',
      soEstudante: false,
    },
  ],
}
