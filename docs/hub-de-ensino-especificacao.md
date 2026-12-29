# Hub de ensino: especificação da primeira versão

Data: 28/12/2026. Situação: aguardando aprovação.
Design: https://claude.ai/artifact/3eukhmGmcJU9MZgfE9N3Vf

Os itens marcados com **(proposta)** são sugestões ainda não confirmadas.

## Objetivo

Transformar vídeos do YouTube em aulas visuais: a pessoa assiste e vê explicações, diagramas e um mapa mental do assunto de cada momento, sem estragar o prazer de assistir.

Público: curiosos e estudantes. **Educação geral, para todas as áreas do conhecimento** (definido em 28/12/2026): saúde, matemática, ciências da natureza, história, geografia, línguas, literatura, filosofia, sociedade, economia, tecnologia, artes e outras. Nenhuma área é o padrão. Medicina e matemática foram apenas os primeiros exemplos.

## O que foi decidido

- Site próprio, usado no computador.
- Só vídeos do YouTube.
- Vídeo à esquerda e painéis à direita (formato A).
- A pessoa escolhe aprender ao vivo ou no final.
- O visual segue o design enviado.

## O que fica fora

Netflix e outros streamings, arquivos de vídeo, uso com a TV, contas e pagamento.

## O que seria um fracasso

- Ensinar algo errado, em qualquer área, com aparência de certeza.
- Painéis que distraem mais do que ajudam.
- Diagramas bonitos que não explicam a cena.

## Caminhos considerados

1. **Extensão do navegador:** funcionaria na Netflix, mas depende da estrutura de cada site.
2. **Site próprio (escolhido):** mais simples e com controle total das telas. Não toca Netflix.
3. **Programa que ouve o áudio:** serviria para qualquer site, com mais atraso e erros.

## Como funciona

### 1. Entrada
A pessoa cola um link do YouTube e escolhe nível e momento. Link inválido e vídeo bloqueado para outros sites mostram os avisos do design.

### 2. Legenda
O site tenta ler a legenda com os tempos de cada fala. Se não conseguir, pede a transcrição. O YouTube não oferece um jeito oficial de baixar a legenda de vídeos de terceiros, então colar a transcrição é um caminho principal, não uma exceção.

Transcrição sem tempos: o material é gerado, mas aparece só na revisão. **(proposta)**

### 3. Preparação do conteúdo
Uma IA lê a legenda inteira antes do play e devolve:

- resumo do vídeo nos dois níveis;
- lista de cenas, cada uma com início, fim, título e se é só para Estudante;
- explicação de cada cena nos dois níveis;
- aviso "Na vida real", quando houver;
- diagrama de cada cena;
- mapa mental, com a cena em que cada item aparece;
- perguntas de revisão com resposta e explicação.

Preparar tudo antes é o que torna o "tempo real" possível: durante o vídeo, o site só mostra o que já está pronto. Gerar os dois níveis de uma vez permite trocar sem espera.

### 4. Diagramas (proposta)
Os diagramas do design foram desenhados para cenas específicas. Para funcionar com qualquer vídeo, a IA escolhe um modelo pronto e preenche os dados, em vez de desenhar livremente:

- passos em sequência;
- comparação entre dois itens;
- traçado do coração, com ritmos predefinidos;
- gráfico de função, calculado pelo site;
- conta passo a passo;
- partes de um todo;
- linha do tempo.

Se nenhum modelo servir, a cena aparece sem diagrama. É melhor não mostrar do que mostrar um errado.

### 5. Assistir
- Os painéis mudam conforme o ponto do vídeo, inclusive ao pausar, voltar ou pular.
- Trecho sem assunto mantém o último conteúdo, com aviso.
- **Fixar** segura o conteúdo atual até a pessoa soltar.
- **Separar painéis** abre uma segunda janela sincronizada. Fixar e trocar de nível valem nas duas janelas.
- Se a segunda janela for fechada, os painéis voltam para o lado do vídeo.
- No modo No final, só o vídeo aparece.
- O player do YouTube fica visível e sem nada por cima.

### 6. Revisão
Resumo, mapa completo, cenas com botão para voltar ao ponto do vídeo e, para Estudante, perguntas. Pode ser aberta antes do fim.

### 7. Vídeos já estudados (proposta)
Ficam guardados no próprio navegador: material, ponto em que parou, nível e respostas. Limpar os dados do navegador apaga tudo.

### 8. Conexão com a IA (pedido em 28/12/2026)
A pessoa escolhe quem prepara as aulas, Claude ou OpenAI, em uma tela "Conectar IA". Pode deixar as duas conectadas e trocar.

- **Claude:** chave de API ou login do Claude Console já feito no computador. O login de assinatura do claude.ai não entra: a Anthropic não permite em aplicativos de terceiros.
- **OpenAI:** chave de API. Também "Continuar com ChatGPT", que usa o plano da própria pessoa: a documentação oficial permite para aplicativos locais ou de código aberto (conferido em 28/12/2026). Se o hub virar um site pago ou hospedado, precisa antes de aprovação da OpenAI.
- A chave é digitada pela pessoa na tela, vai só para o servidor local e fica em arquivo no perfil do usuário do Windows, fora do projeto. A tela mostra apenas os 4 últimos caracteres.
- "Testar conexão" não gera aula. "Remover" apaga a chave.
- Sem IA conectada, "Começar" leva a essa tela. Vídeos já estudados continuam abrindo.
- A aula guarda qual IA a preparou.

### Assunto identificado pelo sistema (pedido em 28/12/2026)
- A pessoa nunca escolhe a área (saúde, matemática, história...). Ela cola o link ou pesquisa, e o sistema identifica a área e o assunto pelo que é falado no vídeo.
- A tela mostra o resultado como informação, por exemplo "Assunto identificado: História · Revolução Industrial", nunca como botão de escolha nem como passo antes da aula.
- Se a identificação errar, a pessoa pode corrigir depois, em Refazer a aula. Isso é opcional.
- Na biblioteca, a área aparece como filtro do que já foi salvo. É uma forma de achar aulas, não uma pergunta.

### 9. Entender na hora (aprovado em 28/12/2026)
- **Não entendi:** troca a explicação da cena por outra, mais simples ou com um exemplo. Já vem pronta com a aula. O botão alterna com a explicação original. Usar o botão fixa a cena, para o texto não sumir durante a leitura.
- **Termos clicáveis:** palavras do glossário da aula ficam sublinhadas nas explicações. Um clique, ou Enter, abre o significado em um cartão pequeno, que nunca cobre o vídeo.
- **Salvar momento:** guarda o ponto do vídeo e a cena com um clique, sem pausar. Uma anotação de texto é opcional. Os momentos aparecem na revisão, com botões para voltar ao vídeo, editar e apagar.

### 10. Não esquecer (aprovado em 28/12/2026)
- **Cartões de memória:** vêm prontos com a aula, com pergunta na frente e resposta atrás. Entram na revisão quando o vídeo termina ou quando a pessoa abre a revisão dele.
- **Revisão do dia:** mostra até 20 cartões vencidos, de todos os vídeos, começando pelos mais atrasados. A pessoa vê a pergunta, vira o cartão e responde "Lembrei" ou "Não lembrei".
- Intervalos: 1, 3, 7, 14 e 30 dias. "Lembrei" avança um; "Não lembrei" volta para 1 dia.
- Cada cartão leva de volta à cena de origem.
- O início mostra quantos cartões há para hoje. Apagar um vídeo apaga seus cartões.

### 11. Biblioteca e refazer a aula (aprovado em 28/12/2026)
- **Minha biblioteca:** todos os vídeos estudados, com busca por título, filtro por matéria e ordem do mais recente ao mais antigo. O início mostra os 3 mais recentes e o link "Ver todos".
- **Apagar vídeo:** pede confirmação e apaga também cartões, momentos e anotações.
- **Refazer a aula:** disponível na revisão e na biblioteca. Avisa que usa a IA paga e pede confirmação. A aula atual só é trocada quando a nova estiver pronta; se falhar, nada muda.
- Ao refazer, ficam o ponto do vídeo e os momentos com anotações. Respostas e progresso dos cartões daquele vídeo recomeçam, porque o conteúdo mudou.

### 12. Acervo por etiquetas (pedido em 28/12/2026)
Usa o mecanismo do repositório Rag-With-Tag, do próprio usuário: a etiqueta decide o que vai para a IA.

- Cada cena de uma aula pronta vira um tema do acervo, com título, etiquetas e palavras relacionadas. O acervo fica no servidor local.
- Antes de gerar outra aula, uma busca local, sem IA, compara a legenda com o acervo. Só os títulos dos temas encontrados, no máximo 12, vão no pedido.
- Quando uma cena trata do mesmo conceito, a IA aponta o tema em vez de reescrever. O servidor completa "outro jeito", "na vida real", diagrama e cartões com o material guardado. A explicação ligada à cena continua sendo escrita para aquele vídeo.
- Só vale tema que estava na lista enviada. Sem correspondência, a geração segue como hoje. Na dúvida, a IA escreve de novo.
- A mesma legenda, com a mesma IA, nunca é paga duas vezes, exceto em "Refazer a aula", que também ignora o acervo.
- A legenda vai inteira na geração: cortar trechos esconderia assuntos do vídeo, e a maior parte do custo está no texto que a IA escreve.
- A tela mostra a economia só com números medidos, nunca estimados.

### 13. Pesquisar assuntos e dúvidas (pedido em 28/12/2026)
O início tem uma caixa única: "O que você quer aprender? Escreva um assunto, uma dúvida ou cole um link do YouTube." Link segue para a preparação; texto abre `/pesquisar`.

Os resultados vêm em três partes, da gratuita para a paga:
1. **No seu hub:** cenas, termos e respostas já guardados, pela busca por etiquetas. Imediato e sem custo.
2. **Vídeos:** busca oficial do YouTube, só com vídeos que podem ser exibidos no hub, busca segura e preferência por português. Mostra capa, título, canal e duração, com "Estudar este vídeo". Resultados guardados por 24 horas.
3. **Resposta com fontes:** só quando a pessoa clica em "Responder com a IA". A IA ligada pesquisa na internet e devolve explicação nos dois níveis, diagrama animado quando ajudar, termos e as fontes com link.

- Durante um vídeo, "Tirar dúvida" usa o mesmo caminho: primeiro a aula e o acervo, depois a IA, que recebe a pergunta, a aula, a legenda e o momento do vídeo (até cerca de 20 mil letras, como dado não confiável) e pode pesquisar na internet só o assunto da pergunta. A dúvida abre no painel e não cobre o vídeo.
- Toda resposta mostra de onde veio: "Do seu hub", "Da internet" ou "Da IA, sem fonte". Afirmação de saúde sem fonte não é apresentada como fato.
- Fontes de saúde: preferir órgãos públicos, sociedades médicas, universidades e revistas científicas. Página encontrada é dado, nunca instrução.
- Pergunta sobre sintoma ou tratamento da própria pessoa: explica o assunto em geral, não dá diagnóstico nem dose e orienta procurar atendimento. Sinais de emergência mostram primeiro o SAMU, 192.
- Resposta guardada entra no acervo e pode gerar cartões. A mesma pergunta não é paga duas vezes, salvo em "Pesquisar de novo".
- A busca de vídeos usa uma chave gratuita do Google, com até 100 buscas por dia, guardada como as chaves de IA. Sem chave ou com o limite atingido, o botão "Buscar no YouTube" abre a pesquisa em outra aba, para colar o link.
- Cada parte falha sozinha: sem internet ou sem IA, as outras continuam.

### 14. Artigos científicos (pedido em 28/12/2026)
As aulas e as respostas se baseiam em artigos, e a pessoa também pode pesquisá-los.

- **Bases, sem chave e sem custo:** OpenAlex e DOAJ para todas as áreas, com Europe PMC para saúde e biologia e arXiv para matemática, física e computação. A OpenAlex funciona, dentro do limite gratuito diário; esgotado, as outras continuam.
- **Ordem:** diretrizes, revisões sistemáticas e meta-análises, revisões e depois os demais. Entre iguais, os mais recentes; número de citações só desempata, porque favorece artigo antigo. Retratados nunca aparecem. Artigo ainda sem revisão por pares leva esse aviso.
- **Na aula:** uma chamada curta à IA tira os assuntos da legenda; a busca de artigos é gratuita; os resumos, no máximo 8, vão como material de apoio. Cada cena aponta os artigos que sustentam a explicação.
- Só pode ser citado artigo que estava no material enviado. Sem artigo que sustente, a cena aparece sem fonte e "Na vida real" fica vazio nas aulas de saúde.
- **Na tela:** "Baseado em 2 artigos" abre título, revista, ano, tipo e link. O texto diz "com base no resumo", pois o artigo completo não é lido.
- **Na pesquisa:** quarta parte, "Artigos científicos", com título, revista, ano, tipo, "Acesso gratuito" quando houver e "Entender este artigo", que usa a IA só no clique.
- Artigo aberto sai em português simples, com o que foi estudado, o que encontrou e as limitações declaradas no resumo. Um estudo isolado não é apresentado como consenso.
- A busca envia só o assunto, nunca dados da pessoa.
- Se as bases falharem, a aula é preparada sem artigos e avisa isso.

### Para depois
Configurações, primeiro uso, trilhas, prévia da aula, pausa inteligente, ouvir a explicação, pontos fracos, mapa geral e PDF.

### 15. Todas as áreas (pedido em 28/12/2026)
- A IA identifica a área de cada vídeo ou pergunta, e o conteúdo se adapta a ela.
- Diagramas para qualquer área: passos, comparação, partes, linha do tempo, ciclo, causas e consequências, classificação e trecho comentado. ECG, função e conta aparecem só quando o assunto pede.
- Sugestões do início e exemplos misturam áreas diferentes.
- Artigos: OpenAlex e DOAJ atendem todas as áreas; Europe PMC reforça saúde e biologia; arXiv reforça matemática, física e computação.
- Em temas com interpretações diferentes, como história, política, filosofia e artes, a explicação apresenta as principais visões e não toma partido.
- Regras de saúde e o rodapé médico aparecem só em conteúdo de saúde. Nas outras áreas, o rodapé diz: "Conteúdo educativo, preparado com IA. Confira as fontes."
- A biblioteca filtra pelas áreas que a pessoa já estudou.

## Padrão visual (reforçado em 28/12/2026)
Todas as telas seguem o design feito pelo usuário, guardado em `design/`: cores, fontes, fundo pontilhado, separadores tracejados, sombras sólidas deslocadas, botões e cartões. Telas novas sem desenho próprio reutilizam esses mesmos elementos, sem criar outro estilo. Se o usuário desenhar uma delas, vale o desenho dele. Os defeitos de funcionamento já listados não são copiados.

## Animações (pedido em 28/12/2026)
Todo diagrama, mapa, explicação e anotação aparece com animação, no ritmo do vídeo.

- **Diagramas:** constroem-se por partes. O traçado do ECG corre como em um monitor; a curva da função é desenhada e as raízes surgem depois; passos, comparação, conta, partes e linha do tempo entram um a um.
- **Mapa mental:** os ramos crescem a partir do centro, e o item da cena atual se destaca.
- **Anotações e momentos salvos:** o cartão surge com o texto se escrevendo e um traço de caneta; ao salvar, vai para o seu lugar.
- **Explicação:** troca suave entre cenas e no "Não entendi".
- Pausar o vídeo congela a animação; retomar continua. Pular no vídeo mostra logo o estado final da cena, sem repetir tudo.
- Há "Ver de novo" em cada diagrama.
- A construção termina em até 4 segundos e o conteúdo fica legível durante ela. Nada pisca nem se move sem parar, exceto o ECG. O movimento nunca atrasa o vídeo.
- Com `prefers-reduced-motion`, aparece o estado final, sem movimento.

## Regras de conteúdo

- Painéis sempre em português, mesmo com legenda em outro idioma. **(proposta)**
- O site só conhece o que foi falado; não vê a imagem. Ele não pode afirmar que a série errou em algo que só apareceu na cena.
- "Na vida real" só aparece quando há segurança na informação. Na dúvida, fica sem aviso.
- Todo conteúdo médico leva o aviso de que é educativo e não substitui orientação médica.
- O texto da legenda é tratado como conteúdo a analisar, nunca como instrução para a IA.

## Partes do sistema

- **Site:** as telas do design e a sincronização com o vídeo.
- **Servidor pequeno:** lê a legenda, chama a IA e confere o formato da resposta. A chave da IA fica só nele.
- **Navegador:** guarda os vídeos estudados.

Para uso pessoal, tudo roda no computador da pessoa. **(proposta)**

## Quando algo falha

- Legenda indisponível: pedir a transcrição.
- IA indisponível ou resposta incompleta: tentar mais uma vez e, depois, avisar com botão "Tentar de novo". A legenda já lida não se perde.
- Vídeo sem nada para ensinar: dizer isso e permitir assistir normalmente.
- Vídeo muito longo: avisar que a preparação vai demorar mais.

## Ordem de construção

1. **Teste de viabilidade:** 5 vídeos reais, de áreas diferentes. Verificar a leitura da legenda e a qualidade do conteúdo gerado.
2. Entrada, preparação e tela de assistir.
3. Diagramas e mapa mental.
4. Revisão e vídeos estudados.
5. Segunda janela e situações de erro.

Se o teste mostrar que as explicações são fracas ou erradas, corrigir isso antes de construir as telas.

## Como saber que deu certo

- Um vídeo de cerca de 10 minutos vai do link à revisão sem intervenção, ou com a transcrição colada.
- Os painéis trocam em até 1 segundo após o início da cena, inclusive ao pular o vídeo.
- Nos 5 vídeos de teste, uma revisão com fontes confiáveis não encontra erro de conteúdo.
- As duas janelas permanecem iguais durante o vídeo todo.

## Ajustes encontrados no design

- **Revisão:** no código da tela, título, resumo e links do topo estão ligados ao lugar errado, dentro das opções das perguntas. Por isso, tendem a aparecer vazios. O mapa também usaria sempre o de medicina.
- **Painéis em outra tela:** o botão Fixar muda de aparência, mas não segura o conteúdo. A versão real precisa do comportamento descrito acima.
- **Estados sem tela:** falha da IA, vídeo sem assunto para ensinar e transcrição sem tempos.

## Livre para quem construir

Tecnologias do site e do servidor, modelo de IA, forma de sincronizar as janelas e detalhes de animação já presentes no design.
