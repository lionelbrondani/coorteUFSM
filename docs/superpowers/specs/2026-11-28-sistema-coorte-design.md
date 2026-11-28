# Sistema da Coorte de Adolescentes · UFSM — Design

Data: 28/11/2026 · Referências: `ref/Ficha Clínica Coorte de Adolescentes 2025.pdf` e o projeto `ref/Ficha PED/` (Ficha de Odontopediatria, do mesmo autor).

## 1. Intenção

A coorte acompanha sempre os mesmos adolescentes ao longo dos anos. Alunos fazem as coletas (questionário + exames bucais) em escolas e outros locais, muitas vezes sem internet. Hoje a ficha é em papel.

O sistema substitui o papel por um app no tablet/celular do aluno, que:

- permite preencher o exame rápido, no ritmo do ditado do examinador;
- **nunca perde uma coleta**, mesmo sem internet, com o app fechado ou o aparelho reiniciado;
- entrega cada exame ao professor assim que há conexão, já tabulado numa planilha de pesquisa;
- dá ao professor um panorama da pesquisa (quem já foi examinado, quem falta, agendamentos, logs).

Tem que ser **gratuito**: Google (Apps Script + Planilhas) e GitHub Pages.

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos**

- Área do aluno: novo exame, contatos da coorte (com WhatsApp), meus agendamentos, meus exames (lista e contagem), situação de envio.
- Área do professor: dashboard inicial, pacientes da coorte, alunos/usuários, agendamentos, todos os exames, logs, edição de exames.
- Funcionamento 100% offline depois do primeiro acesso, com envio automático quando a conexão volta.
- Dados da pesquisa numa planilha separada, sem identificação, uma linha por exame, colunas prontas para análise.

**Não-objetivos (fora desta versão)**

- Acesso do paciente ou do responsável.
- Correção do exame pelo aluno depois de enviado (só o professor edita).
- App nas lojas (Play Store/App Store).
- PDF da ficha.
- Registro de TCLE ou assentimento.
- Exames de calibração entre examinadores.
- Importar coletas de ondas anteriores. O sistema começa do zero.
- Aplicação do questionário: a aba existe no app, mas o conteúdo e as telas serão feitos numa fase posterior.

**Anti-objetivos (seria fracasso mesmo funcionando)**

- Perder qualquer exame coletado.
- O app não abrir no campo por falta de internet.
- Nome ou contato de paciente aparecer na planilha de pesquisa.
- Preenchimento lento a ponto de o anotador não acompanhar o ditado.

## 3. Restrições

- Custo zero. Conta: uma **conta Google comum (Gmail), dedicada ao projeto**, é a dona do Apps Script e das duas planilhas. Nenhuma conta @ufsm é usada. Conta comum permite implantar o App da Web com "Acesso: qualquer pessoa", que a opção B exige. Na conta comum, o envio de e-mail é limitado a 100 por dia, o que basta para os avisos de agendamento.
- Cotas do Apps Script: 6 min por execução, cerca de 30 execuções simultâneas, envio de e-mail limitado (100/dia em conta comum, 1.500/dia em Workspace).
- Planilha: até 10 milhões de células e 18.278 colunas. Um exame ocupa cerca de 1.400 colunas, o que comporta cerca de 7 mil exames por planilha de coletas. A coorte tem centenas de adolescentes por onda, então sobra espaço por anos.
- Aparelhos: tablets e celulares Android e iPad/iPhone, nos navegadores Chrome e Safari.
- LGPD: dados de saúde de menores. Acesso só para professores e alunos cadastrados, com log de tudo.

## 4. Abordagens consideradas

| | Como funciona | Prós | Contras |
|---|---|---|---|
| **A. Só Apps Script** (como a Ficha PED) | Página servida pelo Apps Script, rascunho e fila no navegador | Uma peça só; login Google pronto | **O app não abre sem internet** (o Apps Script não permite service worker). Se a aba fechar ou o aparelho reiniciar no campo, o aluno fica parado até ter sinal |
| **B. App instalável (PWA) no GitHub Pages + Apps Script como servidor** ✅ | Telas estáticas no GitHub Pages, instaláveis com ícone; service worker guarda o app; dados no IndexedDB; Apps Script recebe e grava nas planilhas | **Abre e funciona offline sempre**; login próprio por e-mail e senha; reaproveita quase todo o código da Ficha PED | Mais peças para configurar uma vez; login próprio a implementar |
| C. KoboToolbox / ODK Collect | Formulário pronto, offline | Muito robusto offline | Não comporta o periograma por teclado, o desenho do ICDAS nem o painel com agendamentos e contatos |

**Escolhida: B**, pelo professor, porque é a única em que o app abre sem internet em qualquer situação, o ponto mais importante da pesquisa.

## 5. Arquitetura

```
 Tablet / celular do aluno                      Google (conta dona UFSM)
┌──────────────────────────────┐             ┌──────────────────────────────┐
│ PWA (GitHub Pages)           │   HTTPS     │ Apps Script (API, doPost)    │
│  service worker → app offline│ ──────────▶ │  valida token, grava, loga   │
│  IndexedDB:                  │ ◀────────── │                              │
│   rascunhos, fila de envio,  │   JSON      │  Planilha SISTEMA            │
│   cache de pacientes/agenda, │             │  Planilha COLETAS (pesquisa) │
│   meus exames                │             │  MailApp (avisos)            │
└──────────────────────────────┘             └──────────────────────────────┘
```

- **Front-end:** HTML/CSS/JS sem framework, como na Ficha PED, para reaproveitar `JsOdontograma`, o editor de ICDAS, `JsDados` e o padrão da fila. Manifesto + service worker com cache de todos os arquivos do app (estratégia "cache primeiro", com atualização em segundo plano e aviso "nova versão disponível").
- **Servidor:** Apps Script implantado como App da Web, "Executar como: eu" e "Acesso: qualquer pessoa". A segurança vem do token de sessão, não do Google. Uma única rota `doPost` recebe `{acao, token, dados}`. O cliente envia `Content-Type: text/plain` para evitar a verificação prévia de CORS, que o Apps Script não atende.
- **Concorrência:** `LockService` em toda gravação, como em `salvarFicha` da Ficha PED.

## 6. Contas e acesso

- **Perfis:** `professor` e `aluno`. O dono do script é sempre professor.
- **Criar acesso:** o professor cadastra nome, e-mail e perfil no painel. O sistema envia por e-mail um código de primeiro acesso (validade de 7 dias). A pessoa abre o app, informa e-mail + código e define a senha.
- **Login:** e-mail + senha. A senha é guardada no servidor como hash com sal (PBKDF2 calculado no navegador e hash com sal do resultado no servidor; o detalhe exato fica com o construtor). O servidor devolve um token de sessão (validade de 30 dias, renovado a cada uso).
- **Login offline:** depois do primeiro login online, o aparelho guarda um verificador local da senha (PBKDF2 com sal local). Sem internet, o aluno entra com a mesma senha. O que ele fizer offline fica na fila e é enviado com o token quando a conexão voltar. Se o token tiver vencido, o app pede a senha de novo antes de enviar e **não apaga a fila**.
- **Esqueci a senha:** o professor gera um novo código de acesso no painel.
- **Desativar usuário:** o professor desativa a conta. O token deixa de valer. Na próxima sincronização, o aparelho envia o que estiver pendente (o servidor aceita exames de usuário desativado coletados antes da desativação) e depois apaga o cache de pacientes.
- **Quem vê o quê:**
  - Professor: tudo (nomes, contatos, todos os exames, logs) e edição de exames.
  - Aluno: lista da coorte inteira com nome, contato e situação; os próprios agendamentos; os próprios exames (somente leitura). Não vê exames de outros alunos.

## 7. Dados

### 7.1 Planilha SISTEMA (identificada; nunca compartilhar por link)

| Aba | Conteúdo |
|---|---|
| `Usuarios` | id, nome, e-mail, perfil, ativo, hash da senha, sal, código de acesso + validade, criado em |
| `Pacientes` | **código permanente** (ex.: `K7M2-Q9XP`), nome, data de nascimento, sexo, WhatsApp, nome e telefone do responsável, escola, turma, endereço/bairro, observações, ativo na coorte |
| `Agendamentos` | id, código do paciente, aluno, data/hora, local, observação, situação (agendado/realizado/faltou/cancelado), id do exame que o fechou, criado por |
| `Ondas` | ano/rótulo da onda (ex.: `2026`), início, fim, ativa (só uma ativa por vez) |
| `Questionario` | uma linha por pergunta: id, ordem, seção, texto, tipo (sim/não, escolha única, múltipla, número, texto), opções, obrigatória, ativa |
| `Sessoes` | token (hash), usuário, criado em, último uso, expira em |
| `Log` | quando, quem, ação, alvo, detalhe |
| `Recebidos` | **cópia bruta** de todo envio (JSON completo, idEnvio, quem, quando), gravada **antes** de qualquer outra coisa. É a rede de segurança: se algo falhar ao tabular, o exame está aqui |

O cadastro começa vazio, sem códigos anteriores. O código permanente é gerado pelo sistema. O professor alimenta `Pacientes` de três formas:
- cadastrando um a um no painel;
- **importando** uma lista colada de outra planilha, com pré-visualização e conferência de duplicados;
- **aceitando os pacientes provisórios** criados pelos alunos no campo (ver 8.10).

### 7.2 Planilha COLETAS (pesquisa, sem identificação)

Uma linha por versão de exame. A versão mais recente de cada exame fica marcada (`atual = 1`). Colunas, nesta ordem:

1. **Controle:** `idExame`, `versao`, `atual`, `codigoPaciente`, `onda`, `dataExame`, `idadeMeses`, `sexo`, `aluno` (id, não e-mail), `examinador`, `anotador`, `latitude`, `longitude`, `precisaoGps`, `recebidoEm`, `versaoApp`.
2. **Cabeçalho clínico:** `peso`, `altura`, `aparelhoOrto` (0/1).
3. **Questionário:** uma coluna por pergunta (`Q_<id>`), com o valor codificado (0/1 para sim/não, código da opção para escolhas).
4. **Supragengival:** `IPV_<dente>_<face>_<sítio>`, `ISG_...`, `FRP_...` com 0/1. Face = `V`, `P` (palatina, superiores) ou `L` (lingual, inferiores); sítio = `D`, `M` ou o meio (`V`/`P`/`L`). Ex.: `IPV_16_V_D`, `ISG_36_L_M`. Dente ausente = vazio.
5. **Subgengival:** `PS_<dente>_<face>_<sítio>`, `NIC_...` (número), `SS_...` (0/1).
6. **ICDAS:** por dente e face (V, M, O, D, L): `ICDAS_<dente>_<face>` (0–6), `ATIV_<dente>_<face>` (a/i), `REST_<dente>_<face>` (CIV/RC/AMG/RP).
7. **Resumos calculados:** `IPV_pct`, `ISG_pct`, `FRP_pct`, `SS_pct`, `PS_media`, `NIC_media`, sítios com PS ≥ 4, `ICDAS_lesoes`, `ICDAS_ativas`, `restauradas`, dentes presentes.
8. **Dentes:** `DENTE_<n>` (1 presente, 0 ausente).

A ordem das colunas é fixa e gerada a partir da mesma definição de dentes/faces usada nas telas.

Dentes da ficha: 17–11, 21–27, 47–41, 31–37 (28 dentes; terceiros molares fora, como na ficha impressa).

## 8. Funcionamento offline e garantia de não perder dados

Este é o requisito central.

1. **Primeiro acesso com internet:** instala o app e baixa pacientes, agendamentos, questionário, onda ativa e os exames do aluno. O app pede `navigator.storage.persist()` para o navegador não apagar os dados.
2. **Salvar a cada toque:** o exame em andamento é gravado no IndexedDB a cada alteração. Fechar a aba, travar ou reiniciar o aparelho não perde nada. Ao reabrir, o app oferece continuar o exame.
3. **Enviar = entrar na fila:** ao tocar em "Enviar", o exame vai para a fila com um `idEnvio` único e sai do rascunho. **A fila só remove o exame depois que o servidor confirma** que gravou em `Recebidos` e em `COLETAS`. O servidor é idempotente pelo `idEnvio`: reenviar nunca duplica.
4. **Quando tenta enviar:** ao abrir o app, ao voltar a conexão (evento `online`), a cada 60 s enquanto houver fila e conexão, e pelo botão "Enviar agora". Não depende de Background Sync, que não existe no Safari.
5. **Visibilidade:** um contador fixo no topo ("3 exames aguardando envio") e um aviso ao sair da conta com fila pendente. **Sair da conta não apaga a fila.**
6. **Cópia de segurança:** o botão "Baixar cópia de segurança" gera um arquivo `.json` com a fila e os rascunhos. Na área do professor, "Importar cópia de segurança" envia esse arquivo pelo mesmo caminho idempotente. Serve para tablet quebrado ou trocado antes de sincronizar.
7. **Erros definitivos** (ex.: paciente excluído): o exame continua na fila, marcado em vermelho com o motivo. Só sai se o professor resolver ou se o aluno descartar com confirmação dupla.
8. **Cache de pacientes e agendamentos:** atualizado a cada sincronização. Mudanças que o professor fizer aparecem no aparelho na próxima conexão.
9. **Tablet compartilhado** *(decisão do construtor)*: o app aceita mais de um usuário no mesmo aparelho. Rascunhos, fila e verificador de senha ficam separados por usuário, e cada fila é enviada com o token do próprio dono.
10. **Paciente fora da lista:** o aluno pode fazer o exame de um adolescente que não está na lista. Ele cadastra um **paciente provisório**, offline se preciso: nome, nascimento, sexo, WhatsApp, escola e responsável, com código gerado no aparelho e prefixo `P-`. O exame é recebido e guardado normalmente e fica como **"paciente aguardando aceite"** no dashboard do professor. O professor pode:
    - **aceitar:** o paciente entra na coorte com código definitivo, e os exames passam para esse código, também em COLETAS;
    - **unir** a um paciente já cadastrado (quando é a mesma pessoa);
    - **recusar:** o exame é mantido, mas marcado como fora da coorte, e não entra nas contagens.
11. **Exame repetido na mesma onda** *(decisão do construtor)*: o servidor aceita e grava, mas marca os dois como "possível duplicado" no dashboard, para o professor decidir qual vale (`atual`).

## 9. Telas do aluno

- **Início:** agendamentos de hoje e próximos (com botão WhatsApp), botão "Novo exame", contador "Meus exames: 42 (12 nesta onda)", situação da fila.
- **Agendar coleta:** o aluno marca as próprias coletas, por exemplo quando o professor avisou pelo WhatsApp. Pela lista de contatos ou pelo início, ele escolhe paciente, data/hora e local. O agendamento fica no nome dele, aparece para o professor e vai para o log. Funciona offline (entra na fila como o exame). O aluno pode reagendar ou cancelar os próprios agendamentos. Se o paciente já tiver outro agendamento ativo, o app avisa antes de salvar.
- **Contatos da coorte:** busca por nome/código/escola; filtros (pendente nesta onda, agendado, coletado). Cada paciente mostra idade, escola, situação na onda ativa, data da última coleta, agendamento (se houver) e o botão **WhatsApp** (`https://wa.me/55<número>`). Tocar abre a ficha do paciente com contato do responsável e o histórico de coletas (datas e quem coletou).
- **Meus exames:** lista com data, paciente e situação ("enviado" ou "aguardando envio"); abrir mostra o exame em modo leitura.
- **Novo exame** (pode começar pelo agendamento ou pela lista de contatos):
  1. **Identificação:** paciente (já preenchido se veio do agendamento), data (hoje), examinador, anotador (escolhidos da lista de usuários, com opção de texto), peso, altura, aparelho ortodôntico. **GPS capturado automaticamente** ao abrir o exame (se negado ou indisponível, segue sem e registra "sem localização").
  2. **Dentes presentes:** todos marcados por padrão. Tocar cicla entre presente → ausente → decíduo → não examinável (ex.: banda ortodôntica, erupção parcial). Ausentes e não examináveis são pulados nas etapas seguintes; decíduo segue normalmente. Em COLETAS, `DENTE_<n>` = 1 presente, 0 ausente, 2 decíduo, 9 não examinável. *(Decisão do construtor.)*
  3. **Questionário (desenvolvido numa fase posterior):** nesta versão, a etapa aparece no fluxo do exame como uma aba "Aplicar questionário", marcada "em breve", e não bloqueia o envio. O que vem abaixo descreve a fase posterior e serve para não fechar portas agora: aba `Questionario` e o bloco `Q_` em COLETAS, que por enquanto ficam vazios. Quando for feito, o questionário será gerado da aba `Questionario`, uma pergunta por bloco, com botões grandes. Aplicado pelo aluno, que lê as perguntas e marca as respostas. Regras *(decisões do construtor)*:
     - Pulo simples: a coluna `mostrarSe` traz uma condição (`Q_fuma = 1`).
     - Múltipla escolha vira uma coluna 0/1 por opção (`Q_<id>_<opcao>`).
     - Com a onda ativa, perguntas não são editadas nem apagadas, só desativadas ou acrescentadas. Uma pergunta nova vira coluna nova no fim do bloco do questionário, e exames antigos ficam vazios nela.
  4. **Supragengival (IPV / ISG / FRP):** seletor do índice no topo (IPV amarelo, ISG vermelho, FRP outra cor). Cada dente tem 6 quadrados (D, meio, M na vestibular; D, meio, M na palatina/lingual), na mesma disposição da ficha impressa. Tocar marca e desmarca. Na tela só aparecem cores; o 0/1 fica no banco. Percentuais aparecem no rodapé.
  5. **Subgengival (PS / NIC / SS):** teclado numérico na sequência da tabela, da esquerda para a direita, como o examinador dita: 17→27 vestibular, 17→27 palatina, 47→37 vestibular, 47→37 lingual, pulando ausentes. Em cada dente, os sítios seguem a ordem impressa: D, V, M nos quadrantes 1 e 4 (17–11, 47–41) e M, V, D nos quadrantes 2 e 3 (21–27, 31–37). Os valores vão de 0 a 12. O teclado mostra em destaque **0, 1, 2, 3 e 4**, os mais comuns, e um botão **"5+"** que abre os valores de 5 a 12 e fecha depois do toque. Para cada sítio, o anotador toca o PS e depois o NIC, e o cursor avança sozinho. O botão **SS** marca o sítio atual como sangrante, e ele aparece em **vermelho**. "⌫" volta um sítio. Tocar num sítio já preenchido leva o cursor até ele. A tabela inteira fica visível acima do teclado, como na ficha.
  6. **ICDAS e restaurações:** odontograma e editor por face **copiados da Ficha PED** (escore 0–6, atividade a/i, restauração CIV/RC/AMG/RP, navegação dente a dente).
  7. **Revisar e enviar:** resumo por seção, avisos de campos obrigatórios vazios, botão "Enviar". Cada seção pode ser marcada "não realizada" com motivo.

```
Dente 16 · Vestibular                     sítio 5 de 168
   D        V        M
 [2|3]    [3|5]    [ _|_ ]  ← cursor        (SS = fundo vermelho)
  PS|NIC
  [ 0 ]  [ 1 ]  [ 2 ]  [ 3 ]  [ 4 ]   [5+]
                                [ SS ] [⌫ Voltar]
 "5+" abre:  [5] [6] [7] [8] [9] [10] [11] [12]
```

Depois de enviado, o aluno não edita mais o exame.

## 10. Telas do professor

- **Dashboard (tela inicial):** progresso da onda ativa (coletados / total da coorte, %), coletas da semana, agendamentos dos próximos dias, agendamentos vencidos sem exame, últimos exames recebidos, coletas por aluno e por escola, pacientes sem contato há mais tempo.
- **Pacientes:** lista e edição, importação, situação por onda, histórico de exames de cada um (com evolução dos índices, como a tela de evolução da Ficha PED), WhatsApp.
- **Agendamentos:** criar (paciente, aluno, data/hora, local, observação), editar, cancelar, marcar falta. Ao criar ou alterar, o aluno vê no app na próxima sincronização e recebe um **e-mail** com os dados. A lista mostra quem criou cada agendamento (professor ou o próprio aluno).
- **Pacientes aguardando aceite:** provisórios criados pelos alunos, com os botões aceitar, unir e recusar (ver 8.10). Aparecem destacados no dashboard.
- **Exames:** todos, com filtros (onda, aluno, escola, data). Abrir mostra o exame completo; **editar** cria uma nova versão (a anterior fica guardada) e registra no log.
- **Usuários:** cadastrar aluno/professor, gerar código de acesso, desativar.
- **Questionário e ondas:** editar perguntas (ou direto na aba) e definir a onda ativa.
- **Logs:** tabela filtrável do `Log` (login, envio, edição, importação, criação de agendamento etc.).
- **Planilhas:** links para SISTEMA e COLETAS; importar cópia de segurança.

## 11. Reaproveitamento da Ficha PED

| Da Ficha PED | Uso aqui |
|---|---|
| `JsOdontograma.html` (geometria, desenho SVG das faces) | ICDAS igual; base para o desenho dos 6 sítios do IPV/ISG/FRP |
| Editor de face (`abrirEditor`/`renderEditor` em `JsApp.html`) e listas `ICDAS`, `ATIVIDADE`, `RESTAURACOES` de `JsDados.html` | ICDAS e restaurações |
| `Fila` / `enviarFila` (`JsBanco.html`) | Mesma lógica, trocando `localStorage` por IndexedDB e `google.script.run` por `fetch` |
| `salvarFicha` (idempotência por `idEnvio`, `LockService`, versões), `registrar_`, `acrescentarLinha_` com formato texto (`Code.gs`) | Servidor |
| `tools/gas-falso.js`, `montar-previa.js`, `testar*.js` | Prévia local e testes |
| Visual (`Styles.html`) | Ponto de partida para manter a identidade |

Não se reaproveita a criptografia de nome com a senha dos professores: aqui alunos também precisam ver nomes e contatos. A proteção é o login, o log e a separação das planilhas.

## 12. Segurança e LGPD

- Planilha COLETAS sem nome, contato nem data de nascimento (só idade em meses e código).
- Planilhas compartilhadas só com e-mails específicos, nunca por link.
- Todo acesso pelo app passa por token. Ações sensíveis (listar pacientes, abrir exame, editar, importar, exportar) vão para o `Log`.
- **Risco aceito:** o cache da coorte (nomes e WhatsApp) fica no aparelho para funcionar offline. Mitigações: o app pede a senha ao abrir depois de 12 h sem uso; desativar o usuário apaga o cache na próxima conexão; recomendação de bloqueio de tela nos tablets.

## 13. Ficou com o construtor

- Estrutura de arquivos, organização do JS, estilo visual (partindo da Ficha PED).
- Detalhes do hash de senha e do formato do token.
- Biblioteca de IndexedDB (ou API nativa).
- Layout exato do dashboard e dos gráficos.
- Mensagens de erro e textos de ajuda.

## 14. Pendências do professor

- **Conteúdo do questionário:** para a fase posterior. Nesta versão, só a aba "Aplicar questionário" com o aviso "em breve".
- **Criar a conta Gmail dedicada ao projeto** antes da primeira implantação.
- **Campos exatos do cadastro de paciente:** a lista em 7.1 é a proposta.
