# Coorte: coleta de exames bucais

Aplicativo para tablets e celulares que funciona **sem internet**. Os alunos fazem os exames no campo; o aparelho guarda tudo e envia sozinho quando a internet volta. Os dados chegam a uma planilha Google (aba `COLETAS`), sem nome nem contato dos pacientes. Nenhum exame se perde e nenhum exame é gravado duas vezes.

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
clasp create --type webapp --rootDir servidor
```

No `clasp login`, entre com o Gmail do projeto. Antes disso, em <https://script.google.com/home/usersettings>, ligue a opção "Google Apps Script API".

### 3. Enviar o servidor

```
npm run montar && clasp push
```

### 4. Implantar o App da Web

1. No terminal, rode `clasp open` (abre o editor do Apps Script).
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

1. Crie um repositório **público** no GitHub (o Pages gratuito exige repositório público).
2. No terminal, na pasta do projeto, guarde tudo (inclusive o link `/exec` que você colou em `app/js/config.js` no passo 4; sem isso o aplicativo publicado não encontra o servidor):
   ```
   git add -A
   git commit -m "Primeira publicação"
   ```
   Se aparecer "not a git repository", a pasta ainda não é um repositório: rode antes `git init` e depois repita os dois comandos acima. Se o Git pedir seu nome e e-mail, rode `git config user.name "Seu Nome"` e `git config user.email "seu-email@gmail.com"` e repita.
3. Ligue a pasta ao repositório do GitHub e envie: `git remote add origin <endereço do repositório>` (se já existir um `origin`, use `git remote set-url origin <endereço>`), depois `git push -u origin HEAD`.
4. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
5. Aguarde a aba **Actions** ficar verde. O endereço do aplicativo aparece em Settings → Pages.

Só a pasta `app/` é publicada. As pastas `ref/`, `servidor/gerado/` e o arquivo `.clasp.json` ficam fora do repositório.

### 8. Preparar cada tablet

1. Abra o link do aplicativo no navegador do tablet **com internet**.
2. Escolha "Primeiro acesso", informe o e-mail, o código recebido e crie uma senha.
3. Instale o aplicativo: **Adicionar à tela inicial** (Chrome: menu ⋮; Safari: botão Compartilhar).
4. Abra o aplicativo uma vez pelo ícone, ainda com internet, e espere carregar a lista de pacientes.

### 9. Teste de campo

Antes de ir a campo, com um tablet:

1. Ligue o **modo avião**.
2. Abra o aplicativo pelo ícone.
3. Faça um exame completo e envie (ele fica "aguardando envio").
4. Desligue o modo avião.
5. Confira na planilha `COLETAS` que a linha chegou.

### 10. Atualizar o aplicativo

A cada mudança no aplicativo (qualquer arquivo dentro de `app/`):

1. Mude o número da versão **nos dois lugares, iguais**: `CONFIG.versao` em `app/js/config.js` e `VERSAO` em `app/sw.js`. (O teste `testes/sw.test.js` falha se forem diferentes.)
2. Rode `npm run montar && clasp push`.
3. No editor do Apps Script: **Implantar → Gerenciar implantações → editar (lápis) → Versão: Nova versão → Implantar**.
4. Guarde e publique: `git add -A`, `git commit -m "Versão 1.0.1"` (com o número da nova versão) e `git push`. Sem o `commit`, a mudança não chega ao Pages.

Os tablets mostram "Nova versão disponível" e o aluno toca em **Atualizar**.

### 11. Segurança

**Nunca compartilhe as planilhas por link.** Só a conta Gmail do projeto deve ter acesso a elas. Os alunos nunca abrem a planilha: usam só o aplicativo.

## Conferir na primeira implantação

Faça estas três conferências uma vez, logo depois de implantar:

- **a) Nome começando com "="**: cadastre um paciente provisório com nome `=teste` e envie o exame. Na planilha "Coorte · Sistema", aba "Pacientes", a célula do nome deve mostrar exatamente `=teste`, sem apóstrofo na frente e sem ser lida como fórmula.
- **b) Um exame de verdade**: envie um exame e confira que a linha apareceu em `COLETAS` e que, na aba `Recebidos`, o resultado é `gravado`.
- **c) Modo avião**: faça o teste de campo do passo 9.

## Uso do dia a dia

- Os alunos entram com e-mail e senha. Offline, o aplicativo aceita a senha guardada no aparelho.
- O exame é salvo no aparelho a cada toque. Só sai do aparelho depois que o servidor confirma.
- Em "Início → Baixar cópia de segurança" o aluno gera um arquivo com tudo o que está na fila. O professor pode importá-lo se algo der errado.
- O aplicativo pede a senha de novo depois de 12 horas sem uso. Sair da conta não apaga exames nem rascunhos.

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
