// A aula pronta de um vídeo de verdade, escrita à mão: os tempos seguem o que o vídeo
// trata em cada trecho; os textos são nossos e a legenda não é copiada nem guardada.
import type { Aula, Diagrama, Textos } from './tipos'

export const videoPronto = {
  id: 'neP2J172XDs',
  titulo: 'Revolução industrial e industria 4.0 - da Primeira a Quarta (resumo ilustrado)',
  canal: 'geo ilustrada',
  duracao: 479,
}

const textos = (curioso: string, estudante: string): Textos => ({ curioso, estudante })
const iguais = (texto: string): Textos => textos(texto, texto)
const nosDois = (diagrama: Diagrama) => ({ curioso: diagrama, estudante: diagrama })

export const aulaPronta: Aula = {
  materia: 'historia',
  fontes: [],
  resumo: textos(
    'A indústria mudou em quatro grandes ondas: a máquina a vapor, a eletricidade com o petróleo e o aço, a eletrônica com os computadores e, hoje, as fábricas conectadas e automatizadas.',
    'As quatro Revoluções Industriais reorganizam energia, técnica e trabalho: carvão e vapor (c. 1760), eletricidade, petróleo e aço (c. 1870), eletrônica e informática (pós-1945) e a integração digital chamada Indústria 4.0 (anos 2010).',
  ),
  cenas: [
    {
      id: 'artesanato',
      inicio: 88,
      fim: 124,
      soEstudante: false,
      titulo: textos('Antes das máquinas', 'Do artesanato à máquina'),
      explicacao: textos(
        'Antes das fábricas, quase tudo era feito à mão, uma peça de cada vez. Produzia-se pouco, e a população crescia.',
        'Na produção artesanal, o artesão dominava o processo inteiro, com ferramentas próprias e baixa produtividade. A partir de 1760, na Grã-Bretanha, a mecanização começa a mudar esse quadro.',
      ),
      outroJeito: textos(
        'É a diferença entre fazer um bolo em casa e ter uma fábrica de bolos: em casa, sai um por vez.',
        'Compare quem controla o quê: o artesão decide o ritmo e conhece todas as etapas; o operário de fábrica faz uma parte, no ritmo da máquina.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois({
        tipo: 'comparacao',
        esquerda: { titulo: 'Artesanato', pontos: ['Feito à mão', 'Uma pessoa faz a peça inteira', 'Pouca quantidade'] },
        direita: { titulo: 'Indústria', pontos: ['Feito com máquinas', 'Trabalho dividido em tarefas', 'Muita quantidade'] },
      }),
    },
    {
      id: 'primeira',
      inicio: 124,
      fim: 188,
      soEstudante: false,
      titulo: textos('Carvão e vapor', 'Primeira Revolução Industrial'),
      explicacao: textos(
        'Começou na Inglaterra, por volta de 1760. Queimar carvão fazia vapor, e o vapor movia máquinas e, depois, trens.',
        'Entre c. 1760 e 1840, a máquina a vapor, aperfeiçoada por James Watt, converte calor em movimento e impulsiona tecelagens e ferrovias. O geógrafo Milton Santos descreve essa passagem de um meio natural para um meio técnico.',
      ),
      outroJeito: textos(
        'Pense numa chaleira: a água ferve e o vapor empurra a tampa. Num motor, esse empurrão vira a roda de uma máquina.',
        'A cadeia é: carvão queimado, água vira vapor, o vapor empurra um pistão, o pistão gira uma roda. A energia deixa de depender de músculo, vento ou rio.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois({
        tipo: 'causas',
        causas: ['Carvão mineral disponível', 'Capital para investir', 'Procura crescente por produtos'],
        fato: 'Máquina a vapor na indústria',
        consequencias: ['Produção muito maior', 'Ferrovias para cargas e pessoas', 'Cidades industriais crescem'],
      }),
    },
    {
      id: 'segunda',
      inicio: 188,
      fim: 261,
      soEstudante: false,
      titulo: textos('Eletricidade, petróleo e aço', 'Segunda Revolução Industrial'),
      explicacao: textos(
        'Perto de 1870, chegaram a eletricidade, o petróleo e o aço. A indústria se espalhou para outros países.',
        'A partir de c. 1870, eletricidade, petróleo, aço barato e química abrem novos setores. A industrialização se firma na Alemanha, na França, na Bélgica, nos Estados Unidos e no Japão.',
      ),
      outroJeito: textos(
        'É a época que trouxe a lâmpada, o motor do carro e estruturas de aço: coisas que ainda usamos todos os dias.',
        'O que muda em relação à primeira onda: de carvão e ferro para eletricidade, petróleo e aço, e de um país pioneiro para várias potências industriais.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois({
        tipo: 'classificacao',
        raiz: 'O que chegou na segunda revolução',
        grupos: [
          { nome: 'Energia', exemplos: ['eletricidade', 'petróleo'] },
          { nome: 'Material', exemplos: ['aço'] },
          { nome: 'Novos produtores', exemplos: ['Alemanha', 'Estados Unidos', 'Japão'] },
        ],
      }),
    },
    {
      id: 'fordismo',
      inicio: 261,
      fim: 288,
      soEstudante: false,
      titulo: textos('A linha de montagem', 'Fordismo'),
      explicacao: textos(
        'Na fábrica de Henry Ford, o carro passava por uma esteira e cada pessoa fazia sempre a mesma tarefa. Ficou mais rápido e mais barato.',
        'O fordismo combina linha de montagem móvel (Highland Park, 1913), peças padronizadas e tarefas repetitivas. A produção em massa barateia o automóvel.',
      ),
      outroJeito: textos(
        'Como numa lanchonete: um monta o pão, outro põe o recheio, outro embala. Ninguém faz tudo.',
        'A lógica é levar o trabalho até o trabalhador: menos deslocamento, movimentos repetidos e ritmo ditado pela esteira.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois({ tipo: 'passos', itens: ['A peça chega pela esteira', 'Cada pessoa faz uma só tarefa', 'O carro sai pronto no fim da linha'] }),
    },
    {
      id: 'terceira',
      inicio: 288,
      fim: 342,
      soEstudante: false,
      titulo: textos('Computadores e robôs', 'Terceira Revolução Industrial'),
      explicacao: textos(
        'Depois da Segunda Guerra, ciência e indústria andaram juntas: vieram a eletrônica, os computadores, os robôs e a comunicação rápida.',
        'A revolução técnico-científica, do pós-1945, integra pesquisa e produção: transistor, informática, robótica, telecomunicações e transportes. Para Milton Santos, é o meio técnico-científico-informacional.',
      ),
      outroJeito: textos(
        'É quando o conhecimento vira a peça mais valiosa: não basta ter máquina, é preciso saber programá-la.',
        'O diferencial é a informação: a ciência deixa de ser apoio e passa a ser força produtiva, o que sustenta a globalização.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois({
        tipo: 'partes',
        todo: 'Terceira revolução',
        partes: [
          { nome: 'Informática', descricao: 'computadores tratam informação' },
          { nome: 'Robótica', descricao: 'máquinas programadas fazem tarefas' },
          { nome: 'Comunicação e transporte', descricao: 'aproximam mercados do mundo todo' },
        ],
      }),
    },
    {
      id: 'toyotismo',
      inicio: 342,
      fim: 358,
      soEstudante: true,
      titulo: iguais('Toyotismo: produção flexível'),
      explicacao: iguais(
        'Desenvolvido no Japão, na Toyota, o toyotismo produz conforme a demanda (just-in-time), com pouco estoque e trabalhadores que assumem várias funções.',
      ),
      outroJeito: iguais('Em vez de fazer milhares de itens iguais e guardar, faz-se o que foi pedido, na hora em que é preciso.'),
      naVidaReal: null,
      fonteIds: [],
      diagrama: {
        curioso: null,
        estudante: {
          tipo: 'comparacao',
          esquerda: { titulo: 'Fordismo', pontos: ['Produção em massa', 'Grandes estoques', 'Uma tarefa por pessoa'] },
          direita: { titulo: 'Toyotismo', pontos: ['Produção conforme o pedido', 'Estoque mínimo', 'Equipes com várias funções'] },
        },
      },
    },
    {
      id: 'quarta',
      inicio: 392,
      fim: 461,
      soEstudante: false,
      titulo: textos('Fábricas conectadas', 'Quarta Revolução: Indústria 4.0'),
      explicacao: textos(
        'É a fase de agora: máquinas conectadas à internet, inteligência artificial e dados na nuvem tornam as fábricas mais automáticas.',
        'A expressão Indústria 4.0 surgiu na Alemanha em 2011. Ela integra internet das coisas, computação em nuvem, robótica avançada, inteligência artificial, realidade aumentada e cibersegurança, e depende de materiais como as terras raras.',
      ),
      outroJeito: textos(
        'Imagine uma máquina que percebe que vai quebrar e pede manutenção antes. É esse tipo de fábrica.',
        'A novidade é a ligação entre o mundo físico e o digital: sensores medem, sistemas analisam e as máquinas se ajustam com pouca intervenção.',
      ),
      naVidaReal: null,
      fonteIds: [],
      diagrama: nosDois({
        tipo: 'linha-do-tempo',
        eventos: [
          { quando: 'c. 1760', oque: '1ª: carvão e máquina a vapor' },
          { quando: 'c. 1870', oque: '2ª: eletricidade, petróleo e aço' },
          { quando: 'após 1945', oque: '3ª: eletrônica e computadores' },
          { quando: 'anos 2010', oque: '4ª: fábricas conectadas e inteligentes' },
        ],
      }),
    },
  ],
  mapa: {
    raiz: 'Revoluções industriais',
    ramos: [
      {
        nome: 'Primeira',
        itens: [
          { nome: iguais('Artesanato'), cenaId: 'artesanato', soEstudante: false },
          { nome: iguais('Carvão e vapor'), cenaId: 'primeira', soEstudante: false },
          { nome: iguais('Ferrovias'), cenaId: 'primeira', soEstudante: false },
        ],
      },
      {
        nome: 'Segunda',
        itens: [
          { nome: iguais('Eletricidade e petróleo'), cenaId: 'segunda', soEstudante: false },
          { nome: iguais('Aço'), cenaId: 'segunda', soEstudante: false },
          { nome: textos('Linha de montagem', 'Fordismo'), cenaId: 'fordismo', soEstudante: false },
        ],
      },
      {
        nome: 'Terceira',
        itens: [
          { nome: iguais('Computadores e robôs'), cenaId: 'terceira', soEstudante: false },
          { nome: iguais('Toyotismo'), cenaId: 'toyotismo', soEstudante: true },
        ],
      },
      { nome: 'Quarta', itens: [{ nome: iguais('Indústria 4.0'), cenaId: 'quarta', soEstudante: false }] },
    ],
  },
  perguntas: [
    {
      texto: 'Qual fonte de energia marcou a Primeira Revolução Industrial?',
      opcoes: ['Carvão mineral', 'Energia nuclear', 'Energia solar'],
      certa: 0,
      explicacao: 'O carvão queimado gerava o vapor que movia máquinas e locomotivas.',
    },
    {
      texto: 'O que caracteriza o fordismo?',
      opcoes: ['Produção artesanal sob encomenda', 'Linha de montagem e produção em massa', 'Fábricas sem trabalhadores'],
      certa: 1,
      explicacao: 'A linha de montagem divide o trabalho em tarefas repetidas e aumenta a escala.',
    },
    {
      texto: 'Qual destas tecnologias é típica da Indústria 4.0?',
      opcoes: ['Máquina a vapor', 'Internet das coisas', 'Tear manual'],
      certa: 1,
      explicacao: 'Na internet das coisas, equipamentos com sensores trocam dados pela rede.',
    },
  ],
  glossario: [
    { termo: 'produtividade', significado: 'Quanto se produz com o mesmo tempo ou recurso.' },
    { termo: 'mecanização', significado: 'Uso de máquinas no lugar do trabalho manual.' },
    { termo: 'Milton Santos', significado: 'Geógrafo brasileiro (1926–2001) que estudou como a técnica transforma o espaço.' },
    { termo: 'just-in-time', significado: 'Produzir e receber peças na hora em que são necessárias.' },
    { termo: 'internet das coisas', significado: 'Objetos e máquinas com sensores ligados em rede.' },
    { termo: 'terras raras', significado: 'Grupo de 17 elementos químicos usados em ímãs, telas e outros componentes.' },
  ],
  cartoes: [
    { id: 'c1', frente: 'Onde e quando começou a Primeira Revolução Industrial?', verso: 'Na Grã-Bretanha, por volta de 1760.', cenaId: 'primeira', soEstudante: false },
    { id: 'c2', frente: 'Que energias marcaram a Segunda Revolução?', verso: 'Eletricidade e petróleo.', cenaId: 'segunda', soEstudante: false },
    { id: 'c3', frente: 'O que é uma linha de montagem?', verso: 'O produto passa por postos onde cada pessoa faz uma tarefa.', cenaId: 'fordismo', soEstudante: false },
    { id: 'c4', frente: 'O que o toyotismo faz com os estoques?', verso: 'Reduz ao mínimo, produzindo conforme a demanda.', cenaId: 'toyotismo', soEstudante: true },
    { id: 'c5', frente: 'O que é a Indústria 4.0?', verso: 'A integração de máquinas, dados e redes na produção.', cenaId: 'quarta', soEstudante: false },
  ],
}
