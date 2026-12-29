# Hub de ensino, segunda versão, parte 1: movimento e visual

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** botões, troca de telas, aula e acabamento com movimento profissional, no estilo do design do usuário.

**Architecture:** CSS e View Transitions do navegador; nada de biblioteca. Durações e curvas em variáveis de `estilo.css`. `rota.ts` passa a ser o único lugar que troca de tela, inclusive no Voltar.

**Tech Stack:** React 19, Vite 8, TypeScript, Vitest 5, CSS puro.

**Spec:** `docs/hub-de-ensino-especificacao-2.md`, seções "1. Movimento e visual" e "Limites para quem constrói".

## Global Constraints

- Clique responde em até 100 ms; troca de tela dura no máximo 300 ms e nunca segura a pessoa; uma animação pode ser interrompida por outra.
- Só uma coisa chama atenção de cada vez. Nada pisca nem se move sem parar, exceto o ECG.
- Pausar o vídeo congela; pular mostra o final; construção em até 4 s, legível durante ela.
- Com `prefers-reduced-motion: reduce`, tudo aparece pronto.
- Estilo do design: fundo pontilhado, sombra sólida deslocada, traço de caneta, laranja e azul. Cores só pelas variáveis existentes. Os dois temas com o mesmo cuidado.
- Contraste AA, teclado e leitor de tela; 375, 1024, 1366 e 1920 px sem rolagem lateral.
- Sem instalar pacotes nem baixar arquivos. Não tocar em `src/server/` nem em `src/shared/`. Nenhuma chamada paga à IA.
- Textos em português simples. Player do YouTube sempre visível, sem nada por cima.
- O menu continua com os cinco itens de hoje: "Descobrir" e "Meu aprendizado" entram com as telas que os justificam (partes 2 e 5).

## Review Focus

1. Clicar em um link durante a troca de telas: o segundo clique vale, sem erro no console.
2. Voltar e Avançar do navegador, inclusive rápido: tela certa, posição de rolagem devolvida pelo navegador, sentido invertido.
3. Trocar de cena várias vezes seguidas ou pular no vídeo: estado final correto, sem animação velha por cima.
4. Navegador sem `startViewTransition`: tudo funciona, só sem o deslize.
5. Botão desativado ou esperando resposta: não afunda e não aceita segundo clique.

---

### Task 1: Base de movimento, cliques e trocas de tela

**Files:**
- Modify: `src/web/estilo.css`, `src/web/telas/{entrada,dia,revisao,pesquisar}.css`, `src/web/rota.ts`, `src/web/partes/{Escolha,Cabecalho,CartaoDeVideo,VideoAchado}.tsx`, telas que têm a capa
- Create: `src/web/partes/useMarcador.ts`
- Test: `src/web/rota.test.ts`, `src/web/partes/Escolha.test.tsx`

**Interfaces:**
- Produces: variáveis `--rapido: 100ms`, `--medio: 200ms`, `--tela: 280ms`, `--curva: cubic-bezier(0.2, 0.7, 0.2, 1)`; `useMarcador(ref: RefObject<HTMLElement | null>, chave: unknown): void`, que grava `--marca-x`, `--marca-y`, `--marca-l` e `--marca-a` (px) no recipiente conforme `[aria-pressed="true"], [aria-current="page"]`; atributo `data-voo="<videoId>"` em toda capa; atributo `data-sentido="ir" | "voltar"` em `<html>` durante a troca.

- [ ] **Testes primeiro** (falhando):
  - `navegar` para outra tela chama `startViewTransition` uma vez, com `data-sentido="ir"`; `popstate` para um índice menor usa `"voltar"`; o índice fica em `history.state.hub` e sobrevive a recarregar.
  - Mudar só a consulta (`/pesquisar?q=a` para `?q=b`) não faz transição.
  - Sem a API, com movimento reduzido ou com `popstate.hasUAVisualTransition`, troca direto.
  - Navegar durante uma troca: `skipTransition()` da anterior é chamado, a tela final é a segunda e nenhuma promessa fica rejeitada sem tratamento.
  - Só a capa do vídeo de destino recebe `view-transition-name: voo`, e o nome sai no fim.
  - `Escolha` troca de opção pelo teclado como hoje, e o marcador não aparece para leitor de tela.
- [ ] **Botões:** principais, secundários e `botao-leve` ganham sombra sólida deslocada (3 px; 5 px ao passar o mouse). Ao apertar, o botão anda até a sombra e ela some, em `--rapido`; ao soltar, volta em `--medio`. Só `transform` e `box-shadow`. `:hover` apenas com `@media (hover: hover)`. `:focus-visible` com contorno nítido nos dois temas. Botões de ícone e termos do glossário não ganham sombra. Desativado: sem sombra e sem movimento.
- [ ] **Esperando:** botão com `aria-busy="true"` mostra uma linha tracejada que corre na borda de baixo, mantém o texto e a largura e não aceita outro clique. Usar em todos os botões que hoje só mudam de texto ou desativam enquanto esperam o servidor.
- [ ] **Marcador:** em `Escolha` e no menu, o fundo ou o traço ativo desliza até a opção nova. Na primeira pintura já nasce no lugar. Recalcula com `ResizeObserver`. Quando o menu quebra em duas linhas, continua certo.
- [ ] **Telas:** conteúdo novo entra com deslize de 24 px e opacidade em `--tela`; o topo tem `view-transition-name` próprio e não se mexe. `::view-transition { pointer-events: none }`. A capa voa de Início, Biblioteca, Recomendados e Pesquisar para Preparação, Assistir ou Revisão, e de volta, quando as duas telas a mostram. O voo atual de 0,68 s passa para `--tela`. O player não é capturado no voo.
- [ ] As entradas `surge` só acontecem na primeira abertura do site, para não somar com o deslize.
- [ ] Testes, `npm run typecheck`, `npm run build`, commit.

### Task 2: Movimento durante o ensino

**Files:**
- Modify: `src/web/partes/{Explicacao,Mapa,Paineis}.tsx`, `src/web/partes/construcao.ts`, `src/web/partes/partes.css`, `src/web/partes/diagramas/*`, `src/web/telas/{Revisao,RevisaoDoDia}.tsx` e seus CSS
- Test: os testes ao lado de cada um

**Interfaces:**
- Consumes: variáveis de tempo da Task 1.
- Produces: `Movimento` ganha `atraso?: number` (ms antes da primeira etapa de `useConstrucao`; congela com o vídeo pausado e some ao pular).

- [ ] **Testes primeiro** (falhando): com `atraso: 500`, nenhuma etapa entra antes de 500 ms; pausar durante o atraso segura; pular mostra tudo; "Ver de novo" ignora o atraso; no mapa, trocar a cena move o destaque e deixa um único item com `aria-current`.
- [ ] **Explicação:** o texto é revelado de cima para baixo, no ritmo das linhas, em até 700 ms, com máscara CSS (sem medir linhas e sem partir o texto). O que ainda não chegou fica com opacidade 0,45, nunca invisível. Seleção de texto e leitor de tela veem tudo desde o início.
- [ ] **Ordem:** texto, depois desenho (`atraso` de 500 ms), depois mapa. Total em até 4 s.
- [ ] **Mapa:** um destaque único caminha do item anterior ao novo em 450 ms; se o item estiver fora da área visível do painel, só o painel rola, nunca a página. Itens novos brotam depois.
- [ ] **Grifo:** os termos do glossário ganham um risco de marca-texto que corre uma vez quando o texto chega; ao abrir, o significado cresce a partir do termo.
- [ ] **Respostas:** opção certa recebe um "certo" desenhado a caneta; a errada, um traço curto, e a certa é mostrada. O cartão de memória vira com frente e verso; "Lembrei" sai para a direita e "Não lembrei" volta para a pilha, em até 250 ms e sem impedir a próxima tecla. Nunca só pela cor.
- [ ] Testes, typecheck, build, commit.

### Task 3: Acabamento visual

**Files:**
- Create: `src/web/partes/SimboloDaArea.tsx`, `src/web/partes/Esqueleto.tsx`
- Modify: `src/web/partes/{Assunto,CartaoDeVideo,Parte}.tsx`, `src/web/telas/*.tsx`, CSS das telas
- Test: `src/web/partes/SimboloDaArea.test.tsx`, testes das telas afetadas

**Interfaces:**
- Produces: `SimboloDaArea({ area }: { area: Area })`, SVG de 24 px com traço `currentColor` e `aria-hidden="true"`; `Esqueleto({ quantos, forma }: { quantos: number; forma: 'video' | 'linha' })`, também `aria-hidden`.

- [ ] **Testes primeiro** (falhando): cada uma das 15 áreas de `AreaSchema` tem um desenho diferente; o nome da área continua escrito ao lado; durante a busca, o texto "Buscando vídeos…" continua para o leitor de tela e os esqueletos aparecem; com o resultado, somem.
- [ ] **Símbolos:** desenhados à mão no estilo de caneta do design, em Biblioteca, Revisão e cartões de vídeo estudado.
- [ ] **Esqueletos** em Pesquisar e Recomendados, com a mesma altura do conteúdo, para a tela não pular. Parados: sem brilho correndo.
- [ ] **Revisão:** "Assistir de novo" e "Refazer a aula" lado a lado, mesma altura, com quebra em tela estreita.
- [ ] **Alinhamento:** mesma escala de título, mesma altura de botão (54 px os principais, 44 px os leves) e mesmo espaço entre seções em todas as telas; texto corrido com até 70 caracteres por linha. No menu, sublinhado só no item ativo e ao passar o mouse, já que ele é um menu e não um texto com links.
- [ ] Testes, typecheck, build, commit.

### Task 4: Início largo e calmo (pedido do usuário em 29/12/2026)

Executada logo após a Task 1. Pedidos: "a página inicial está muito parecendo uma landing page. Eu quero que você expande mais horizontalmente" e, sobre a primeira tentativa em duas colunas, "não ficou nada legal", "tá com muita informação". O arranjo abaixo **substitui** o de duas colunas e vale mais que `design/Main.dc.html`; cores, fontes e peças continuam as do design.

Três coisas na tela, nesta ordem, cada uma na largura toda: pesquisar, continuar, rever.

```
HUB DE ENSINO                          Início  Biblioteca  Recomendados ...

O que você quer aprender?
O hub transforma vídeos do YouTube em aulas, com explicação, desenhos...
[ Um assunto ou um link do YouTube                              ] [ Começar ]
[Curioso|Estudante]  [Ao vivo|No final]                  Ver uma demonstração

Continuar                          20 cartões para rever hoje     Ver todos (8)
[ capa ]        [ capa ]        [ capa ]        [ capa ]
Título          Título          Título          Título
===-----        =====---        =-------        ==------

Como funciona:  1 Escolha      2 Assista      3 Revise
Conteúdo educativo...
```

**Files:**
- Modify: `src/web/telas/Inicio.tsx`, `src/web/partes/CartaoDeVideo.tsx`, `src/web/telas/{entrada,dia,pesquisar,revisao}.css`, `src/web/estilo.css`
- Test: testes do Início e do cartão

**Interfaces:**
- Produces: variável `--largura: 1760px` em `estilo.css`, usada pelo topo e pelas telas que hoje têm 1200 px. `CartaoDeVideo` ganha a forma simples, usada só no Início; a Biblioteca continua com a completa.

- [ ] **Testes primeiro** (falhando): com 8 vídeos, o Início mostra uma fileira e "Ver todos (8)"; o cartão simples é um link só, com o ponto em que parou no nome acessível ("Retomar <título>, parou em 3:40 de 5:51") e sem "Remover"; os exemplos de assunto, as descrições das escolhas e o aviso de custo não aparecem no Início; os números 192 e 188 não aparecem no Início (continuam em Pesquisar e Tirar dúvida); a explicação do que o hub faz aparece com e sem vídeos.
- [ ] **Pesquisar:** título "O que você quer aprender?" em uma linha, até 56 px, que também é o rótulo do campo. Campo na largura toda, 64 px de altura, com "Começar" ao lado. Embaixo, uma linha só: as duas escolhas no componente `Escolha`, com rótulo para leitor de tela, e "Ver uma demonstração" no fim.
- [ ] **Continuar:** uma única fileira: 4 cartões a partir de 1500 px, 3 a partir de 1000 px, 2 a partir de 600 px, 1 abaixo. Cada cartão tem capa, título em até 2 linhas e barra de progresso. "Remover" fica só na Biblioteca.
- [ ] **Rever:** um link discreto na linha do título de "Continuar". Sem cartões para hoje, some. Sem vídeos, mas com cartões, aparece sozinho.
- [ ] **Sai do Início:** traço de ECG, frase lateral, exemplos, descrições das escolhas e aviso de custo. **Antes de tirar o aviso de custo, confirmar que ele aparece na Preparação antes de qualquer cobrança;** se não aparecer em algum caminho, manter no Início e relatar.
- [ ] **192 e 188 saem do Início** (pedido do usuário). `LinhaDeAjuda` continua nas outras telas e nas respostas, sem mudança.
- [ ] **O que o hub faz** (pedido do usuário: "informações sobre o que esse sistema faz"), curto para não voltar a pesar:
  - sob o título, uma frase: "O hub transforma vídeos do YouTube em aulas, com explicação, desenhos e mapa mental ao lado do vídeo.";
  - no fim da tela, uma faixa baixa "Como funciona", com três passos lado a lado, cada um com um desenho pequeno a caneta que se traça uma vez: **Escolha** "Escreva um assunto ou cole um link do YouTube."; **Assista** "O vídeo toca, e os painéis explicam cada parte."; **Revise** "Cartões e perguntas ajudam a não esquecer.".
  - Sem caixas nem botões na faixa. Abaixo de 700 px, um passo sob o outro.
- [ ] **Sem vídeos:** só um convite curto e o exemplo pronto, em um cartão.
- [ ] Margem lateral de 48 px a partir de 1100 px, 24 px abaixo e 16 px abaixo de 600 px. Espaço generoso entre as três partes; nada de caixa em volta da pesquisa. Em 1366x768 e 1920x1080, tudo aparece sem rolar.
- [ ] Texto corrido com até 70 caracteres por linha nas telas alargadas; na Revisão, o espaço extra vai para o mapa e as cenas.
- [ ] Conferir 375, 1024, 1366, 1920 e 2560 px, nos dois temas. Testes, typecheck, build, commit.

### Task 5: Desenhos que respondem e exercícios (pedido do usuário em 29/12/2026)

Executada logo após a Task 2. Pedido por voz: "eu quero animações interativas, com essa estética de design que a gente tem e com a estética de educação. Nem o Duolingo propõe" (entendido como "que nem o Duolingo propõe"). Do Duolingo vem o jeito: tocar, responder na hora, lições curtas e retorno claro. Personagem, cores, sons e nomes dele não são copiados.

Usa só o que as aulas já têm: grátis, vale para as aulas já pagas, sem mexer no pedido à IA.

**Files:**
- Modify: `src/web/partes/diagramas/*`, `src/web/telas/Revisao.tsx` e CSS
- Create: `src/web/partes/exercicios/{montar.ts,Ordenar.tsx,Agrupar.tsx,Ligar.tsx,Praticar.tsx,exercicios.css}`
- Test: ao lado de cada um

**Interfaces:**
- Produces: `montarExercicios(aula: Aula, nivel: Nivel, semente: number): Exercicio[]`, com `Exercicio = { id: string; cenaId: string } & ({ tipo: 'ordenar'; certos: string[] } | { tipo: 'agrupar'; grupos: { nome: string; itens: string[] }[] } | { tipo: 'ligar'; pares: { termo: string; significado: string }[] })`; `<Praticar exercicios aoResponder={(id: string, acertou: boolean) => void} aoVerCena={(cenaId: string) => void} />`. A parte 2 (Treino) usa os dois.

- [ ] **Explorar, durante a aula:** a construção termina e o desenho passa a responder a mouse, toque e teclado.
  - Função: um ponto anda pela curva e mostra x e y; controles deslizantes de a, b e c deformam a curva na hora, com "Voltar ao original".
  - Ciclo, partes, causas, linha do tempo e classificação: tocar em uma peça a traz para a frente, acende as ligações dela e mostra a descrição; as outras recuam.
  - Conta: tocar em uma linha destaca o que mudou da anterior.
  - Comparação e trecho: tocar destaca o ponto ou a nota.
  - Explorar fixa a cena, como "Não entendi", e nunca pausa nem cobre o vídeo.
- [ ] **Praticar, na Revisão:** botão "Praticar" abre até 6 exercícios curtos, um por vez, com traço de progresso desenhado a caneta.
  - `ordenar`: passos, linha do tempo e ciclo, com 3 a 6 itens. No ciclo, qualquer ponto de partida vale.
  - `agrupar`: classificação com 2 ou 3 grupos e até 8 exemplos; exemplo repetido em mais de um grupo fica de fora.
  - `ligar`: 4 termos do glossário com 4 significados.
  - Sem material para nenhum, o botão não aparece.
- [ ] **Mexer nas peças:** arrastar com ponteiro ou tocar na peça e no destino; no teclado, setas e Enter. A peça levanta com sombra, as outras abrem espaço e ela encaixa.
- [ ] **Retorno:** "Conferir" só ativa com tudo no lugar. Certo: um traço de caneta passa pelas peças e aparece "Isso mesmo". Errado: só as peças fora do lugar balançam uma vez, a resposta certa é mostrada com "Ver na aula". Sempre com texto e símbolo, nunca só cor; anunciado ao leitor de tela. Quem errou vê o exercício de novo no fim, uma vez.
- [ ] **Fim:** uma pequena comemoração desenhada a caneta, em até 1,5 s e pulável, com "Você acertou 4 de 5". Sem pontos, vidas, sequência de dias nem som.
- [ ] **Testes primeiro:** `montarExercicios` é igual para a mesma semente, nunca entrega a ordem já certa, respeita o nível e descarta textos repetidos; ciclo aceita rotação; os três exercícios se resolvem só com teclado; "Ver na aula" leva à cena; movimento reduzido mostra tudo sem animação.
- [ ] Testes, typecheck, build, commit.
