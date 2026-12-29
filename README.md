# Hub de ensino

Um site que roda no seu computador. Você cola o link de um vídeo do YouTube e, enquanto o vídeo toca, aparecem ao lado a explicação, um desenho e o mapa do assunto. Também dá para fazer perguntas e procurar artigos.

## 1. Instalar (uma vez só)

1. Instale o **Node.js 24 ou mais novo**: <https://nodejs.org>.
2. Abra o **PowerShell** na pasta `hub-de-ensino` (no Explorador de Arquivos, clique com o botão direito na pasta e escolha "Abrir no Terminal").
3. Digite e aperte Enter:

```powershell
npm install
npm run build
```

## 2. Abrir o hub

```powershell
npm start
```

Deixe essa janela aberta e acesse <http://127.0.0.1:3001> no navegador. Para fechar o hub, volte à janela e aperte `Ctrl+C`.

Se aparecer que a porta está ocupada, use outra:

```powershell
$env:HUB_PORTA = 3002; npm start
```

Use sempre o **mesmo endereço e o mesmo navegador**: as aulas, o progresso e os cartões ficam neles (`127.0.0.1:3001`, `localhost:3001` e outra porta contam como sites diferentes). Se uma aula sumir porque você abriu de outro jeito, ela não está perdida: prepare o mesmo vídeo de novo, com a mesma IA, e a aula já paga volta do hub sem custo.

Só este computador consegue abrir o site. Depois de atualizar o hub, rode `npm install` e `npm run build` de novo.

## 3. Conectar a inteligência artificial

Abra **Conectar IA** no topo do site e escolha **uma** das quatro formas.

### Login do Claude (sem copiar chave)

1. Baixe o programa `ant` para Windows em <https://github.com/anthropics/anthropic-cli/releases> e extraia o .zip (windows_amd64).
2. Coloque o arquivo `ant.exe` na pasta `bin` dentro da sua pasta de usuário (`C:\Users\seu-nome\bin`). Crie a pasta se não existir.
3. No PowerShell, rode:

```powershell
& "$env:USERPROFILE\bin\ant.exe" auth login
```

4. O navegador abre. Entre na sua conta.
5. No hub, clique em **Usar o login deste computador**.

O uso é cobrado na sua conta da Anthropic (Claude Console).

### Chave da API do Claude

1. Crie uma chave em <https://platform.claude.com/>.
2. Cole no campo **Chave da API do Claude** e clique em **Salvar**.

Nas duas formas do Claude, o modelo usado exige que a sua conta guarde os dados dos pedidos por 30 dias. Se a conta estiver configurada sem essa retenção, o pedido é recusado.

### Chave da API da OpenAI

1. Crie uma chave em <https://platform.openai.com/api-keys>.
2. Cole no campo **Chave da API da OpenAI** e clique em **Salvar**.

### Seu plano do ChatGPT

Clique em **Continuar com ChatGPT** e entre na sua conta na aba que abrir. Os pedidos passam a contar no seu plano. Para sair ou trocar de conta, use os botões da mesma tela.

## 4. O que custa dinheiro

| O quê | Custa? |
|---|---|
| Ler a legenda do vídeo | Não |
| Rever uma aula que já foi preparada | Não |
| Procurar artigos | Não |
| Procurar vídeos com a chave do YouTube | Não (até a cota gratuita) |
| **Preparar uma aula** | **Sim.** De **US$ 0,23 a 0,38** por vídeo de 5 a 8 minutos (medido em 28/12/2026 com o Claude) |
| **Fazer uma pergunta** ou pedir para entender um artigo | **Sim** |

Com chave ou login, a cobrança vem na sua conta da Anthropic ou da OpenAI. Com o plano do ChatGPT, o uso conta no plano. Vídeos mais longos custam mais. Os preços são dos provedores e podem mudar; o valor mostrado pelo hub é uma estimativa. Cancelar no meio pode cobrar o que já tinha sido usado. Só o botão **Cancelar** interrompe: recarregar ou fechar a aba não cancela, e a aula termina e fica guardada no hub.

## 5. Chave do YouTube (opcional e gratuita)

Com ela, a pesquisa mostra vídeos dentro do hub.

1. Entre em <https://console.cloud.google.com/apis/library/youtube.googleapis.com>.
2. Crie um projeto, se pedir, e ative a **YouTube Data API v3**.
3. Em **Credenciais**, crie uma **chave de API**.
4. Cole em **Chave do YouTube**, na tela Conectar IA.

A cota gratuita padrão dá cerca de 100 buscas por dia.

### Recomendados

A aba **Recomendados** mostra vídeos sobre os assuntos das aulas que você já estudou, sem você escolher nada e sem usar a IA. Com a chave, abrir a aba envia o nome de cada assunto ao YouTube: os 3 mais recentes sozinhos (até 3 das buscas do dia), os demais quando você clica em **Mostrar mais assuntos**. A mesma busca não é repetida por 24 horas enquanto o hub estiver aberto. Sem a chave, a própria aba mostra onde colá-la; ao salvar, os vídeos aparecem ali.

## Modo escuro

No alto de todas as telas há o campo **Tema**: **Sistema** (o padrão, que acompanha o computador), **Claro** ou **Escuro**. A escolha fica guardada no navegador.

## 6. Vídeo sem legenda

O hub precisa da legenda para saber do que o vídeo fala. Se ela não vier sozinha:

1. No YouTube, abra a descrição do vídeo e clique em **Mostrar transcrição**.
2. Selecione o texto, copie (`Ctrl+C`).
3. No hub, cole no campo **Transcrição do vídeo** e clique em **Usar a transcrição**.

Se o texto tiver os tempos de cada fala, os painéis acompanham o vídeo. Sem os tempos, você recebe um resumo com o mapa.

## 7. Onde ficam os seus dados

**Na pasta `C:\Users\seu-nome\.hub-de-ensino`:**

- `conexoes.json`: as suas chaves de API e a chave do YouTube, **em texto simples**;
- `chatgpt.json`: a entrada com o ChatGPT, também **em texto simples**;
- `acervo\`: aulas, respostas (com a pergunta que você escreveu), artigos e o registro de uso.

Quem conseguir abrir essa pasta consegue usar as suas chaves. Não a envie a ninguém nem a coloque em pastas compartilhadas.

**No navegador** (só no endereço do hub): as aulas que você assistiu, onde parou, anotações, momentos salvos e cartões de revisão. Outro navegador não os vê.

**Para fora do computador** vão: a legenda e as suas perguntas (para a IA escolhida), os termos de busca (para os sites de artigos OpenAlex, Europe PMC, DOAJ e arXiv, e para o YouTube), o nome dos assuntos já estudados (para o YouTube, quando a aba Recomendados é aberta com chave) e o link do vídeo (para o YouTube).

## 8. Apagar tudo

1. Em **Conectar IA**, saia do ChatGPT e remova as chaves.
2. Feche o hub (`Ctrl+C`).
3. Apague a pasta:

```powershell
Remove-Item -Recurse -Force "$env:USERPROFILE\.hub-de-ensino"
```

4. No navegador, com o hub como endereço, apague os **dados do site** (nas configurações de privacidade, procure por `127.0.0.1`).
5. Nos sites dos provedores, apague as chaves que você criou. Se usou o ChatGPT, desconecte o aplicativo nas configurações dele.

Se usou o login do Claude, rode `& "$env:USERPROFILE\bin\ant.exe" auth logout`.

## 9. Limites que vale saber

- A IA pode errar. Confira o que for importante nas fontes. Nada aqui substitui médico, advogado ou professor.
- Se alguém estiver em perigo, ligue **192** (SAMU). Para conversar, **188** (CVV). O hub mostra esses números quando percebe certas palavras, mas ele pode não perceber.
- Só funciona com vídeos do YouTube que permitem aparecer em outros sites.
- Com uma IA de verdade, até agora só a preparação de aulas foi comprovada. As perguntas pagas e o **Entender este artigo** ainda não foram.
- A entrada com o plano do ChatGPT e o uso com a OpenAI ainda não foram testados com uma conta de verdade.
- "Usar outra conta" no ChatGPT sempre começa uma entrada nova; não há lista das contas já usadas.
- Não dá para escolher o modelo de IA.
- Limpar os dados do navegador apaga o seu progresso.

## Para quem programa

`npm test`, `npm run typecheck`, `npm run build`. Desenvolvimento com recarga: `npm run dev` (site em <http://127.0.0.1:5173>).
