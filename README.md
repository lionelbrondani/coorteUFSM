# Coorte: coleta de exames bucais

Site para tablets, celulares e computadores que funciona **sem internet** depois de aberto uma vez. Os alunos fazem os exames no campo; o aparelho guarda tudo e envia sozinho quando a internet volta. Os dados chegam a uma planilha Google (aba `COLETAS`), sem nome nem contato dos pacientes, e cada exame gera a ficha clínica em PDF, guardada numa pasta privada do Drive do projeto. Nenhum exame se perde e nenhum exame é gravado duas vezes.

Este guia é para o professor. Você não precisa saber programar: siga os passos na ordem.

## O que você vai precisar

- Um computador com [Node.js](https://nodejs.org) instalado (versão LTS).
- Uma conta Gmail **nova, só do projeto** (não use conta @ufsm nem pessoal).
- Uma conta no [GitHub](https://github.com) (gratuita).
- Os tablets/celulares dos alunos, com Chrome (Android) ou Safari (iPhone/iPad).

Custo total: zero.

## Implantação passo a passo

### 1. Criar a conta Gmail do projeto

Crie um Gmail só para o projeto. Ele será dono do Apps Script e das planilhas. Anote o e-mail e a senha em lugar seguro.

### 2. Instalar o clasp e criar o projeto no Apps Script

Abra o terminal na pasta do projeto e rode:

```
npm install
npm install -g @google/clasp
clasp login
clasp create-script --type webapp --title "Coorte" --rootDir servidor
git checkout servidor/appsscript.json
```

No `clasp login`, entre com o Gmail do projeto. Antes disso, em <https://script.google.com/home/usersettings>, ligue a opção "Google Apps Script API".

Sobre o comando de criação: no clasp 3.x o nome oficial é `clasp create-script` (`clasp create` continua valendo como apelido; nas versões 2.x só existe `clasp create`, com as mesmas opções: `clasp create --type webapp --title "Coorte" --rootDir servidor`). Depois de criar o projeto, o clasp baixa os arquivos iniciais do Google e **pode sobrescrever** `servidor/appsscript.json`. Por isso o `git checkout servidor/appsscript.json` logo em seguida: ele restaura o arquivo do projeto (fuso, acesso "Qualquer pessoa"). Faça isso **antes** do primeiro `clasp push`. Se o clasp perguntar sobre sobrescrever o manifesto no push, confira que o arquivo é o restaurado e responda sim (ou use `clasp push -f`). Conferido no código do clasp 3.4; se a sua versão se comportar diferente, o importante é só: o `appsscript.json` da pasta `servidor` precisa ser o do projeto antes do push.

### 3. Enviar o servidor

```
npm run montar
clasp push
```

### 3b. Autorizar o Drive (obrigatório, antes de implantar)

As fichas em PDF são guardadas no Drive. Autorize **antes** de implantar; sem isso o Google pode recusar os pedidos do aplicativo.

1. No terminal, rode `clasp open-script` (2.x: `clasp open`).
2. No editor, abra o arquivo `Fichas`, escolha a função `autorizarDrive` no menu e clique em **Executar**.
3. Aceite a permissão. O registro mostra o endereço da pasta "Coorte · Fichas PDF". **Não compartilhe essa pasta por link.**

### 4. Implantar o App da Web

1. No terminal, rode `clasp open-script` (abre o editor do Apps Script; nas versões 2.x do clasp o comando é `clasp open`).
2. Clique em **Implantar → Nova implantação → App da Web**.
3. Em **Executar como**, escolha **Eu**. Em **Quem tem acesso**, escolha **Qualquer pessoa**.
4. Clique em **Implantar** e autorize quando o Google pedir.
5. Copie o link que termina em `/exec`.
6. Abra o arquivo `app/js/config.js` e cole o link no lugar de `COLE_AQUI_O_LINK_EXEC`:

```js
const URL_APPS_SCRIPT = 'https://script.google.com/macros/s/.../exec';
```

(É essa constante que alimenta `CONFIG.urlApi`.)

### 5. Informar o endereço do aplicativo ao servidor

No editor do Apps Script: **Configurações do projeto → Propriedades do script → Editar propriedades do script**. Crie a propriedade `URL_APP` com o link do aplicativo no GitHub Pages (passo 7, algo como `https://seu-usuario.github.io/coorte/`). Esse link vai nos e-mails de código de acesso. Se ainda não souber o link, volte aqui depois do passo 7.

### 6. Criar o primeiro professor

O editor do Apps Script não pede parâmetros, então use uma função auxiliar. No editor, crie um arquivo novo (+ → Script), cole o texto abaixo com o seu e-mail e o seu nome, salve, escolha a função `primeiroProfessor` no menu e clique em **Executar**:

```js
function primeiroProfessor() {
  Logger.log(criarPrimeiroProfessor('seu-email@gmail.com', 'Seu Nome'));
}
```

Anote o **código de acesso** de 8 caracteres que aparece no registro de execução (parte de baixo da tela). Ele vale 7 dias e só pode ser usado uma vez. Esse arquivo auxiliar existe só no editor: o próximo `clasp push` substitui os arquivos do editor pelos da sua pasta e, portanto, o remove (ele não é recriado). Se precisar dele de novo, crie-o outra vez. No aplicativo, use "Primeiro acesso" com esse código e crie sua senha. Depois, na "Área do professor", crie as contas dos alunos: cada um recebe o código por e-mail.

### 7. Publicar o aplicativo no GitHub Pages

1. Crie um repositório **público** no GitHub (o Pages gratuito exige repositório público), vazio, sem README.
2. **Antes do primeiro envio**, ligue o Pages: no GitHub, **Settings → Pages → Build and deployment → Source: GitHub Actions**. (Se o primeiro envio acontecer antes disso, a publicação não roda; veja "Se o Pages não publicou" abaixo.)
3. No terminal, na pasta do projeto, guarde tudo (inclusive o link `/exec` que você colou em `app/js/config.js` no passo 4; sem isso o aplicativo publicado não encontra o servidor):
   ```
   git add -A
   git commit -m "Primeira publicação"
   ```
   Se aparecer "not a git repository", a pasta ainda não é um repositório: rode antes `git init` e depois repita os dois comandos acima. Se o Git pedir seu nome e e-mail, rode `git config user.name "Seu Nome"` e `git config user.email "seu-email@gmail.com"` e repita.
4. Ligue a pasta ao repositório do GitHub e envie (o fluxo de publicação só dispara na ramificação `main`, por isso o `git branch -M main`):
   ```
   git branch -M main
   git remote add origin <endereço do repositório>
   git push -u origin main
   ```
   Se já existir um `origin`, use `git remote set-url origin <endereço>` no lugar do `git remote add`.
5. Aguarde a aba **Actions** ficar verde. O endereço do aplicativo aparece em Settings → Pages.

**Se o Pages não publicou** (por exemplo, o envio foi feito antes de ligar o Pages, ou a execução falhou): confirme o Source "GitHub Actions" (item 2) e rode o fluxo de novo, sem precisar de novo `git push`: aba **Actions → Publicar app no GitHub Pages → Run workflow** (ramificação `main`). Também dá para abrir uma execução antiga e clicar em **Re-run all jobs**.

Só a pasta `app/` é publicada. As pastas `ref/`, `servidor/gerado/` e o arquivo `.clasp.json` ficam fora do repositório.

### 8. Preparar cada tablet

1. Abra o link no navegador do aparelho **com internet**.
2. **No iPhone/iPad, instale primeiro**: Safari, botão Compartilhar → "Adicionar à Tela de Início", e abra sempre pelo ícone. No Android e no computador, instalar é opcional.
3. Faça o primeiro acesso: escolha "Primeiro acesso", informe o e-mail, o código recebido e crie uma senha.
4. Ainda com internet, espere aparecer na tela inicial **"Pronto para usar sem internet ✓"**. Só então o aparelho pode ir a campo.
5. Use sempre o mesmo navegador (ou o ícone, se instalou): cada um guarda os próprios dados. No iPhone/iPad o aplicativo instalado tem armazenamento separado do Safari: contas e exames guardados em um não aparecem no outro, e o Safari pode apagar dados que ficam só nele. (Se o aplicativo for aberto no Safari em vez do ícone, ele mostra um aviso.)

### 9. Teste de campo

Antes de ir a campo, com um tablet:

1. Ligue o **modo avião**.
2. Abra o site de novo (pelo ícone, se instalou).
3. Faça um exame completo e envie (ele fica "aguardando envio").
4. Desligue o modo avião.
5. Confira na planilha `COLETAS` que a linha chegou.

### 10. Atualizar o aplicativo

A cada mudança no aplicativo (qualquer arquivo dentro de `app/`):

1. Mude o número da versão **nos dois lugares, iguais**: `CONFIG.versao` em `app/js/config.js` e `VERSAO` em `app/sw.js`. (O teste `testes/sw.test.js` falha se forem diferentes.)
2. Rode `npm run montar` e, em seguida, `clasp push`.
3. No editor do Apps Script: **Implantar → Gerenciar implantações → editar (lápis) → Versão: Nova versão → Implantar**.
4. Guarde e publique: `git add -A`, `git commit -m "Versão 1.0.1"` (com o número da nova versão) e `git push`. Sem o `commit`, a mudança não chega ao Pages.

Os tablets mostram "Nova versão disponível" e o aluno toca em **Atualizar**.

### 10b. Atualizar da versão 1.0.1 para a 1.1.0

Faça **nesta ordem**:

1. Com internet, abra o aplicativo em cada aparelho e espere sumir o aviso de exames aguardando envio.
2. `npm install`, depois `npm run montar` e `clasp push`.
3. No editor do Apps Script, execute `autorizarDrive` e aceite a permissão (passo 3b).
4. **Implantar → Gerenciar implantações → editar (lápis) → Versão: Nova versão → Implantar**. O link `/exec` continua o mesmo.
5. Publique o aplicativo: `git add -A`, `git commit -m "Versão 1.1.0"` e `git push` na ramificação `main`.
6. Em cada aparelho, com internet, toque em **Atualizar** quando aparecer "Nova versão disponível" e espere "Pronto para usar sem internet ✓".

Os exames já enviados podem ser abertos na nova versão e ganham o PDF sozinhos, aos poucos, quando o aluno que os fez abrir o aplicativo com internet.

### 10c. Atualizar para a versão 1.4.0

A 1.4.0 traz o exame por quadrante (com a opção Boca toda), o SS como passo do cursor no subgengival, a pergunta antes de sair pelo botão voltar do celular, o botão para excluir um exame em andamento e a lupa com a legenda do ICDAS. O servidor também ficou mais rápido: cada pedido abre a planilha uma vez só e, na maior parte das vezes, não espera mais a vez de outro aparelho.

1. Com internet, abra o aplicativo em cada aparelho e espere sumir o aviso de exames aguardando envio.
2. `npm install`, depois `npm run montar` e `clasp push`.
3. **Implantar → Gerenciar implantações → editar (lápis) → Versão: Nova versão → Implantar**. O link `/exec` continua o mesmo. É este passo que deixa a lista de pacientes e os envios mais rápidos.
4. Publique o aplicativo: `git add -A`, `git commit -m "Versão 1.4.0"` e `git push` na ramificação `main`.
5. Em cada aparelho, com internet, toque em **Atualizar** quando aparecer "Nova versão disponível" e espere "Pronto para usar sem internet ✓".

A ordem entre servidor e aplicativo não importa: nenhuma ação da API mudou, então o aplicativo novo funciona com o servidor antigo e vice-versa. Nenhum dado muda: planilha, fichas e PDF continuam iguais.

### 11. Segurança

**Nunca compartilhe as planilhas nem a pasta "Coorte · Fichas PDF" por link.** Só a conta Gmail do projeto deve ter acesso a elas. Os PDFs têm o nome do adolescente; por isso ficam fora da planilha `COLETAS`. Os alunos nunca abrem a planilha: usam só o aplicativo.

## Conferir na primeira implantação

Faça estas três conferências uma vez, logo depois de implantar, **antes de ter dados reais** (assim a limpeza é só apagar as linhas de teste).

- **a) Texto que parece fórmula** (confere se o Sheets não "come" nem executa o texto). **Não colete com alunos antes de (a) passar.** Cadastre um paciente provisório com nome `=teste` e WhatsApp `+5555999990000` e envie o exame. Na planilha "Coorte · Sistema", aba "Pacientes", a célula do nome deve mostrar exatamente `=teste` e a do WhatsApp exatamente `+5555999990000`: sem apóstrofo visível na frente, sem ser lida como fórmula ou como número (o servidor grava um apóstrofo invisível antes de `=`, `+`, `@` e `-`). Se aparecer `#NOME?`, `#ERRO!` ou o `+` sumir, pare e avise quem mantém o sistema.
- **b) Um exame de verdade**: envie um exame e confira que a linha apareceu em `COLETAS` e que, na aba `Recebidos`, o resultado é `gravado`.
- **c) Modo avião**: faça o teste de campo do passo 9.

**Limpeza dos dados de teste** (faça depois das três conferências, apagando a linha inteira: botão direito no número da linha → **Excluir linha**):

- "Coorte · Sistema" → aba `Pacientes`: a linha do paciente de teste (`=teste`).
- "Coorte · Coletas" → aba `Coletas`: as linhas dos exames de teste.
- "Coorte · Sistema" → aba `Recebidos`: as linhas dos envios de teste.
- "Coorte · Sistema" → aba `Fichas`: as linhas dos exames de teste. No Drive, os PDFs de teste dentro de "Coorte · Fichas PDF" (apague os arquivos, não as pastas).
- "Coorte · Sistema" → aba `Log`: as linhas de teste (opcional; o Log é só histórico).

Mantenha as contas dos professores e alunos (aba `Usuarios`) e a linha de cabeçalho de cada aba. Se um exame de teste ficar em `COLETAS`, ele entra nos resultados da pesquisa.

## Uso do dia a dia

- Os alunos entram com e-mail e senha. Offline, o aplicativo aceita a senha guardada no aparelho.
- O exame é salvo no aparelho a cada toque. Só sai do aparelho depois que o servidor confirma.
- Em "Início → Baixar cópia de segurança" o aluno gera um arquivo com tudo o que está na fila. O professor pode importá-lo se algo der errado.
- O aplicativo pede a senha de novo depois de 12 horas sem uso. Sair da conta não apaga exames nem rascunhos. Ao sair com exames aguardando envio, o aplicativo avisa; eles continuam no aparelho e são enviados (inclusive os de outras contas entradas antes neste aparelho, desde que a sessão delas não tenha vencido) assim que houver internet.
- Se aparecer a faixa "Sua sessão venceu", o aluno pode continuar coletando offline; os exames só serão enviados depois de entrar de novo com internet.

## Fichas em PDF e exames enviados

- **Ao enviar**, o exame vai primeiro; o PDF vai logo depois. Se o PDF falhar, o exame já está salvo e o PDF é enviado de novo depois ("PDF pendente" em Meus exames).
- **Onde fica:** Drive do projeto, pasta "Coorte · Fichas PDF", uma subpasta por onda. A aba `Fichas` da planilha "Coorte · Sistema" tem o link de cada um.
- **Ver um exame:** o aluno abre os próprios em "Meus exames"; o professor abre todos em "Área do professor → Exames". "Baixar PDF" gera o arquivo na hora, com os dados atuais de `COLETAS` (o aluno vê primeiro a cópia do aparelho; com internet, ela é atualizada em seguida e a ficha avisa se mudou; sem internet, vale a cópia). O PDF do Drive é o registro do momento do envio: se a planilha for corrigida à mão, os dois podem diferir.
- **No aparelho** ficam só os exames da própria conta, para abrir sem internet. Os que o professor abre não ficam guardados. O PDF só é salvo se alguém tocar em "Baixar PDF".
- **Como é preenchido:** IPV, ISG, FRP (fator retentivo de placa) e SS com `1` ou `0`; dente ausente com um traço; não examinável, tracejado; decíduo, o número dele (ex.: `55`) ao lado do impresso. Na planilha, o decíduo fica na coluna do permanente da mesma posição, com `DENTE_15 = 2`.
- **Se um aluno for desativado** antes de o PDF ser enviado, o exame dele fica sem PDF no Drive; o professor pode baixá-lo pela tela da ficha.
- **Nova onda, ficha nova:** coloque o PDF em `app/ficha/`, acrescente-o em `MODELOS` (`app/js/ficha-pdf.js`) e em `ARQUIVOS` (`app/sw.js`). As posições das casas estão em `app/js/ficha-medidas.js` e só servem se o desenho for o mesmo. `node tools/reduzir-ficha.js entrada.pdf saida.pdf` diminui o arquivo; `node tools/ficha-exemplo.js` gera fichas de exemplo em `test-results/` para conferir.
- **Logos e identidade visual:** cores, fontes (Poppins e Bebas Neue, em `app/fontes/`, licença SIL OFL) e o sorriso seguem os posts da Coorte. `node tools/gerar-logos.js` refaz a logo branca do topo, a da UFSM e os ícones a partir de `ref/logo com nome.png` e `ref/ufsm png.png`; para usar uma exportação maior da logo com nome, passe o arquivo: `node tools/gerar-logos.js logo-grande.png`. Os ícones de traço ficam no `index.html` (`<symbol id="i-...">`) e a lista em `app/js/icones.js`.

## Para desenvolvedores

### Comandos

| Comando | O que faz |
| --- | --- |
| `npm install` | instala as dependências |
| `npm test` | monta os módulos do servidor e roda todos os testes |
| `npm run e2e` | teste ponta a ponta: abre o aplicativo no Edge, faz um exame offline, volta a internet e confere a planilha (precisa do Microsoft Edge) |
| `npm run dev` | prévia local em <http://localhost:8080>, com um servidor falso e banco em `test-results/banco-local.json` |
| `npm run montar` | copia os módulos compartilhados para `servidor/gerado/` |

Para criar o primeiro professor na prévia local, com o servidor `npm run dev` **parado**:

```
node tools/servidor-local.js --primeiro-professor professor@exemplo.com "Nome do Professor"
```

Isso é só para desenvolvimento. Em produção, use `criarPrimeiroProfessor` no editor do Apps Script (passo 6). Com dois processos usando o mesmo arquivo de banco, um sobrescreve o outro.

### Estrutura de pastas

- `app/`: o aplicativo (PWA), raiz do GitHub Pages. `js/telas/` tem uma tela por arquivo; `sw.js` é o service worker.
- `servidor/`: o Apps Script (`.gs`). `servidor/gerado/` é gerado por `npm run montar` e não vai para o git.
- `tools/`: ferramentas de desenvolvimento (servidor local, imitação do Google, montagem, teste ponta a ponta).
- `testes/`: testes automáticos (`node --test`).
- `docs/`: planos e especificações do projeto.

Os módulos `app/js/esquema.js`, `resumos.js` e `tabulacao.js` são compartilhados com o servidor: não podem usar DOM e só importam um ao outro.
