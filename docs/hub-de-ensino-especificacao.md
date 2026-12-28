# Hub de ensino: especificação da primeira versão

Data: 28/12/2026. Situação: aguardando aprovação.
Design: https://claude.ai/artifact/3eukhmGmcJU9MZgfE9N3Vf

Os itens marcados com **(proposta)** são sugestões ainda não confirmadas.

## Objetivo

Transformar vídeos do YouTube em aulas visuais: a pessoa assiste e vê explicações, diagramas e um mapa mental do assunto de cada momento, sem estragar o prazer de assistir.

Público: curiosos e estudantes. Foco: cenas de séries médicas e vídeos de medicina; matemática também entra.

## O que foi decidido

- Site próprio, usado no computador.
- Só vídeos do YouTube.
- Vídeo à esquerda e painéis à direita (formato A).
- A pessoa escolhe aprender ao vivo ou no final.
- O visual segue o design enviado.

## O que fica fora

Netflix e outros streamings, arquivos de vídeo, uso com a TV, contas e pagamento.

## O que seria um fracasso

- Ensinar medicina errada com aparência de certeza.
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

1. **Teste de viabilidade:** 5 vídeos reais (3 médicos, 2 de matemática). Verificar a leitura da legenda e a qualidade do conteúdo gerado.
2. Entrada, preparação e tela de assistir.
3. Diagramas e mapa mental.
4. Revisão e vídeos estudados.
5. Segunda janela e situações de erro.

Se o teste mostrar que as explicações são fracas ou erradas, corrigir isso antes de construir as telas.

## Como saber que deu certo

- Um vídeo de cerca de 10 minutos vai do link à revisão sem intervenção, ou com a transcrição colada.
- Os painéis trocam em até 1 segundo após o início da cena, inclusive ao pular o vídeo.
- Nos 5 vídeos de teste, uma revisão com fontes confiáveis não encontra erro médico ou matemático.
- As duas janelas permanecem iguais durante o vídeo todo.

## Ajustes encontrados no design

- **Revisão:** no código da tela, título, resumo e links do topo estão ligados ao lugar errado, dentro das opções das perguntas. Por isso, tendem a aparecer vazios. O mapa também usaria sempre o de medicina.
- **Painéis em outra tela:** o botão Fixar muda de aparência, mas não segura o conteúdo. A versão real precisa do comportamento descrito acima.
- **Estados sem tela:** falha da IA, vídeo sem assunto para ensinar e transcrição sem tempos.

## Livre para quem construir

Tecnologias do site e do servidor, modelo de IA, forma de sincronizar as janelas e detalhes de animação já presentes no design.
