# Hub de ensino: segunda versão

Situação: **aprovada pelo usuário** (29/12/2026). Completa `hub-de-ensino-especificacao.md`; as regras de lá continuam valendo.

## O que foi pedido

Meu aprendizado, Trilhas, Aula mais viva, Caderno para imprimir ou salvar em PDF, e melhorias visuais com animações durante o ensino, na troca de telas e nos cliques, "algo profissional e bem feito".

## Para que serve (minha leitura)

Hoje cada aula funciona sozinha. A segunda versão liga as aulas: a pessoa vê o que já sabe, o que precisa rever e o que vem depois, em um site gostoso de usar.

## O que seria um fracasso

- Animação que atrasa um clique, distrai da explicação ou cansa.
- Dizer que a pessoa "domina" algo sem ter como saber.
- Cobrar de novo por aulas já pagas.
- Um menu tão cheio que ninguém acha nada.

## Ordem

1. Movimento e visual
2. Meu aprendizado
3. Caderno
4. Aula mais viva
5. Trilhas

O visual vem primeiro porque as telas novas já nascem com ele. **No fim da parte 1 o usuário vê o resultado antes de a parte 2 começar.** Trilhas fica por último: é a única que usa IA paga e aproveita o que a parte 2 descobre.

## Menu

Com três telas novas o menu teria oito itens e não caberia em 1024 px. Fica com cinco, e as telas próximas viram abas:

| Menu | Abas |
|---|---|
| Início | |
| Biblioteca | Vídeos · Caderno |
| Descobrir | Recomendados · Trilhas |
| Meu aprendizado | Visão geral · Mapa · Treino · Revisão do dia |
| Conectar IA | |

Os endereços atuais (`/recomendados`, `/hoje`, `/biblioteca`) continuam funcionando. Pesquisar continua a partir do Início.

## 1. Movimento e visual

O estilo é o do design do usuário: fundo pontilhado, sombra sólida deslocada, traço de caneta, laranja e azul. Nada de estilo novo.

**Cliques.** O botão afunda na própria sombra ao ser apertado e volta ao soltar. Ao passar o mouse, a sombra cresce um pouco. Escolhas (Curioso/Estudante, abas) têm um marcador que desliza até a opção. Botão que espera uma resposta mostra que está trabalhando. O foco do teclado tem o mesmo cuidado que o mouse.

**Troca de telas.** O topo fica parado e o conteúdo novo entra com um deslize curto; ao voltar, o sentido se inverte. A capa do vídeo voa do cartão até a aula e até a revisão.

**Durante o ensino.** Na troca de cena, a explicação entra linha a linha, o desenho se constrói em seguida e o mapa caminha até o assunto novo. O termo explicado ganha um grifo de marca-texto. Acerto, erro e cartão virado têm resposta própria, sem festa exagerada.

**Animações interativas (pedido em 29/12/2026, com o Duolingo como referência de jeito).** Os desenhos respondem ao toque durante a aula: mover um ponto na curva, abrir uma etapa do ciclo, acender uma causa. Na revisão, **Praticar** traz exercícios curtos feitos com o material da aula: pôr em ordem, separar em grupos e ligar termo e significado, com resposta na hora. Não usa IA. Sem pontos, vidas nem cobrança de presença, e sem copiar a identidade do Duolingo.

**Acabamento.** Títulos, botões e espaços alinhados em todas as telas; na revisão, os botões ficam lado a lado em vez de empilhados. Um símbolo desenhado para cada área do conhecimento, com texto junto. Cartões vazios com a forma do conteúdo enquanto ele carrega.

**Regras.** Clique responde em até 100 ms; troca de tela dura no máximo 300 ms e nunca segura a pessoa; uma animação pode ser interrompida por outra. Só uma coisa chama atenção de cada vez. Valem as regras antigas: pausar o vídeo congela, pular mostra o final, e com movimento reduzido no sistema tudo aparece pronto. Os dois temas ficam com o mesmo cuidado.

## 2. Meu aprendizado

Usa só o que já está guardado. Não gasta IA.

- **Visão geral:** aulas estudadas, assuntos por área, cartões para hoje e pontos a rever. Sem sequência de dias nem pontuação que cobre presença.
- **Mapa:** todos os assuntos estudados, agrupados por área e ligados quando têm termos ou etiquetas em comum. Um clique abre o assunto, com as aulas dele e o caminho para a cena. Há também a versão em lista, para teclado e leitor de tela.
- **Pontos a rever:** cartões marcados "Não lembrei" e perguntas erradas, juntos por assunto. O cartão leva à cena do vídeo; a pergunta leva à revisão da aula, porque as perguntas não têm cena marcada. Um ponto sai da lista quando a pessoa acerta depois.
- **Treino:** 10 itens misturados de várias aulas, com os pontos a rever primeiro. No nível Estudante, perguntas, cartões e os exercícios de Praticar; no Curioso, cartões e exercícios. O treino não altera as datas da Revisão do dia.

O hub passa a guardar o histórico de acertos e erros a partir de agora; o que foi feito antes não tem data. As telas dizem "você acertou 3 de 4", nunca "você domina".

## 3. Caderno

- Momentos salvos, anotações e respostas da IA em um só lugar, por aula, com busca e filtro.
- Dá para editar e apagar uma anotação ou momento ali mesmo, com confirmação para apagar.
- **Imprimir ou salvar em PDF:** a pessoa escolhe as aulas e o que incluir (resumo, mapa, momentos, respostas, cartões) e vê a prévia. O arquivo sai pela janela de impressão do navegador, em "Salvar como PDF", sempre em fundo claro, com fontes citadas e avisos de saúde.

## 4. Aula mais viva

- **Pausa com pergunta:** ao terminar uma cena que tem cartão, o vídeo pausa e a pergunta aparece no painel, nunca sobre o vídeo. A pessoa pensa, vê a resposta e continua. No máximo uma a cada 2 minutos, com "Pular" e "Desligar pausas". **Começa desligada**; um botão na aula liga. Não acontece ao pular no vídeo nem no modo No final.
- **Ouvir a explicação:** um botão lê a explicação com a voz em português do navegador. O vídeo pausa e volta a tocar no fim, se estava tocando. A linha lida fica grifada. São usadas primeiro as vozes do próprio computador; sem voz em português, o botão explica o motivo.

## 5. Trilhas

- A pessoa escreve o que quer aprender. O hub identifica a área e propõe de 4 a 6 etapas, do básico ao avançado, cada uma com uma frase do que se aprende.
- Montar o roteiro usa a IA pequena, só depois do clique, com o aviso de custo (estimativa: menos de US$ 0,01 com o Claude).
- Cada etapa mostra até 3 vídeos do YouTube. A busca acontece ao abrir a etapa, uma por etapa, para não gastar a cota do dia. Etapa já estudada aparece como feita, sem custo.
- **A aula de cada etapa só é paga quando a pessoa clica em prepará-la**, como hoje (de US$ 0,23 a 0,38 nas cinco medidas). A trilha nunca prepara várias sozinha.
- A pessoa pode trocar o vídeo, pular, reordenar e apagar etapas. O progresso fica guardado.
- O hub avisa que a ordem é da IA e que os vídeos não foram conferidos. Assuntos de risco seguem as regras de segurança atuais.
- Sem chave do YouTube, a tela pede a chave ali mesmo.

## Caminhos considerados

**Animações**
- *CSS e troca de tela do próprio navegador* **(escolhido)**: leve, sem instalar nada, continua o que já existe.
- *Biblioteca de animação*: mais recursos prontos, mas pesa mais e mistura dois jeitos de animar.
- *Animações prontas em arquivo*: bonitas, mas não mostram o conteúdo da aula.

**Meu aprendizado**
- *Calcular com o que está guardado* **(escolhido)**: grátis, na hora, funciona sem internet.
- *Pedir para a IA analisar*: ligações mais ricas entre assuntos, mas paga e pode inventar.

**PDF**
- *Impressão do navegador* **(escolhido)**: texto nítido e pesquisável, sem instalar nada.
- *Gerar o arquivo no servidor*: um clique a menos, mas exige um programa pesado.

**Trilhas**
- *IA pequena monta o roteiro e o YouTube traz os vídeos* **(escolhido)**: a ordem faz sentido e custa centavos.
- *Só busca no YouTube*: grátis, mas não garante uma sequência.

## Limites para quem constrói

- **Não mudar as instruções nem o formato pedido à IA para as aulas.** A chave das aulas guardadas depende deles: mudar faria o hub cobrar outra vez por aulas já pagas. Por isso as perguntas continuam sem cena marcada.
- Dados novos em chaves próprias do navegador, sem alterar o formato dos atuais. Registro ilegível não se perde nem derruba a tela.
- Sem instalar pacotes nem baixar arquivos.
- Contraste, teclado e leitor de tela conferidos em cada tela, nos dois temas, em 375, 1024, 1366 e 1920 px.
- Testes pagos só com nova autorização, dizendo o valor.

## Fica fora

Filtro dos Recomendados (cortes muito curtos e música infantil) e cópia de segurança do progresso: foram sugeridos e não foram pedidos. Também contas de usuário, celular como tela principal e outros sites de vídeo.

## Livre para quem construir

Durações exatas dentro dos limites, desenho dos símbolos das áreas, forma do mapa geral, textos curtos e organização do código.

## Como saber que deu certo

- A pessoa abre Meu aprendizado e acha, em até dois cliques, a cena de algo que errou.
- O Caderno vira um PDF legível, com texto selecionável.
- Uma trilha é montada sem preparar nem cobrar nenhuma aula.
- Uma aula já paga continua abrindo de graça depois de todas as mudanças.
- Nenhuma animação atrasa um clique, e tudo funciona com movimento reduzido.
