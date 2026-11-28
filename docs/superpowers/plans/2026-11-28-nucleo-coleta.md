# Núcleo de Coleta — Plano de Implementação (Plano 1 de 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alunos instalam o app no tablet, entram com e-mail e senha, preenchem o exame completo (identificação, dentes, IPV/ISG/FRP, PS/NIC/SS, ICDAS) mesmo sem internet, e cada exame chega tabulado à planilha COLETAS sem nunca se perder.

**Architecture:** PWA estática (`app/`, publicada no GitHub Pages) com service worker e IndexedDB. Servidor em Google Apps Script (`servidor/`) com uma rota `doPost` JSON que grava em duas planilhas (SISTEMA e COLETAS). O esquema dental, a tabulação e os resumos são módulos JS únicos em `app/js/`, copiados para o servidor por um script de montagem, para que app e planilha usem exatamente as mesmas colunas.

**Tech Stack:** JavaScript puro (ES modules no navegador, sem framework), Google Apps Script V8, Node 24 (`node --test`), `fake-indexeddb` e `playwright-core` (só desenvolvimento), `@google/clasp` para enviar o servidor, GitHub Actions + Pages.

**Spec:** `docs/superpowers/specs/2026-11-28-sistema-coorte-design.md`

**Fora deste plano:** Plano 2 (contatos com WhatsApp, agendamentos, importação da lista da coorte, aceite/união/recusa de provisórios) e Plano 3 (dashboard, exames com edição em versões, duplicados, logs, ondas). Este plano já cria as abas que eles usam.

## Global Constraints

- Custo zero. Conta Google comum (Gmail) dedicada ao projeto é dona do Apps Script e das duas planilhas; nenhuma conta @ufsm.
- App da Web: "Executar como: eu", "Acesso: qualquer pessoa". Segurança só pelo token de sessão.
- Cliente envia `Content-Type: text/plain` em todo `fetch` ao Apps Script.
- Dentes da ficha: 17–11, 21–27, 47–41, 31–37 (28 dentes, sem terceiros molares).
- COLETAS nunca contém nome, contato nem data de nascimento; só código do paciente e idade em meses.
- Todo envio é gravado em `Recebidos` **antes** de qualquer outra gravação. O exame só sai da fila do aparelho depois de o servidor confirmar.
- Idempotência por `idEnvio`: reenviar nunca duplica.
- Sessão: token válido 30 dias, renovado a cada uso. O app pede a senha de novo depois de 12 h sem uso. Sair da conta **não** apaga fila nem rascunhos.
- Periograma: valores 0–12. Teclado com 0, 1, 2, 3, 4 em destaque e botão "5+" que abre 5–12. SS marcado aparece em vermelho.
- Estados do dente: `p` presente (1), `a` ausente (0), `d` decíduo (2), `x` não examinável (9). `a` e `x` são pulados nas etapas seguintes.
- Aluno não edita exame enviado.
- Questionário: só a aba "Aplicar questionário — em breve". Não bloqueia o envio.
- Textos da interface em português do Brasil. Identificadores em português, como na Ficha PED.
- Repositório público (exigência do Pages gratuito): `ref/`, `.clasp.json` e arquivos gerados ficam fora do git.

## Review Focus

1. **Token vence com exames na fila, offline:** a fila continua intacta; o app pede a senha ao voltar a conexão e envia depois. → teste em Task 8.
2. **Resposta perdida depois de o servidor gravar (timeout):** o reenvio do mesmo `idEnvio` devolve o mesmo `idExame` e não cria segunda linha. → teste em Task 6.
3. **Falha ao gravar no IndexedDB (cota cheia, modo privado):** a tela mostra "NÃO SALVO NO APARELHO" em vermelho e o exame não é tratado como salvo. → teste em Task 10.
4. **Dois alunos no mesmo tablet:** cada fila é enviada só com o token do próprio dono; trocar de conta não mistura nem apaga. → teste em Task 8.
5. **Correção no meio do periograma:** tocar num sítio anterior, corrigir e continuar retoma do sítio seguinte ao corrigido, sem apagar os valores já digitados depois dele. → teste em Task 12.

---

## Estrutura de arquivos

```
COORTE/
  package.json            "type": "module"; scripts test, montar, dev, e2e
  .gitignore              node_modules, ref/, servidor/gerado/, .clasp.json
  .github/workflows/pages.yml   publica app/ no GitHub Pages
  app/                    PWA (raiz do Pages)
    index.html  manifest.webmanifest  sw.js  icones/  css/app.css
    js/config.js          urlApi, versao, listas ICDAS/atividade/restauração, cores
    js/esquema.js         dentes, sítios, sequência do periograma, estados   [compartilhado]
    js/resumos.js         percentuais e médias                              [compartilhado]
    js/tabulacao.js       colunas e linha de COLETAS                        [compartilhado]
    js/db.js  js/api.js  js/auth.js  js/fila.js  js/exame.js  js/gps.js
    js/supra.js  js/periograma.js  js/odontograma.js
    js/app.js             roteador de telas, barra de fila, aviso de nova versão
    js/telas/login.js inicio.js escolher-paciente.js exame.js exame-identificacao.js
            exame-dentes.js exame-supra.js exame-sub.js exame-icdas.js exame-revisar.js
            meus-exames.js professor.js
  servidor/               Apps Script (rootDir do clasp = servidor/)
    appsscript.json Api.gs Planilhas.gs Log.gs Auth.gs Pacientes.gs Exames.gs
    gerado/               Esquema.gs Resumos.gs Tabulacao.gs (saída de tools/montar-servidor.js)
  tools/
    gas-falso.js          imitação de SpreadsheetApp, PropertiesService, LockService,
                          Utilities, MailApp, ContentService (adaptado da Ficha PED)
    carregar-servidor.js  carrega servidor/*.gs + gerado/*.gs num vm.Context com o gas-falso
    montar-servidor.js    copia os 3 módulos compartilhados para servidor/gerado/, removendo `export`
    servidor-local.js     HTTP: serve app/ e encaminha POST /api para doPost (desenvolvimento)
  testes/                 *.test.js (node --test)
```

Convenções compartilhadas por todas as tarefas:

- **Chave de sítio:** `<dente>_<face>_<sitio>`. Face `V`, `P` (superiores) ou `L` (inferiores). Sítio `D`, `M` ou a letra da face para o meio. Ex.: `16_V_D`, `16_V_V`, `36_L_M`.
- **Alfabeto de códigos:** `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`. Paciente `XXXX-XXXX`, provisório `P-XXXX-XXXX`, `idExame` com 12 caracteres, código de acesso com 8, `idEnvio` = `crypto.randomUUID()`.
- **Objeto exame** (rascunho no aparelho e corpo do envio):

```js
{ idExame, idEnvio, idUsuario, email, codigoPaciente, pacienteNovo /* null ou {nome, nascimento, sexo, whatsapp, responsavel, telefoneResponsavel, escola} */,
  onda, dataExame /* AAAA-MM-DD */, iniciadoEm /* ISO */, atualizadoEm, gps /* {lat,lng,precisao} | null */,
  examinador, anotador, peso, altura, aparelhoOrto /* 0|1|'' */,
  dentes: { '17': 'p', ... },                        // os 28, padrão 'p'
  supra: { ipv: { '16_V_D': 1 }, isg: {}, frp: {} }, // só marcados
  sub:   { ps: { '16_V_D': 3 }, nic: {}, ss: {} },
  icdas: { '16': { O: { s: '2', a: 'a', r: '' } } },
  naoRealizadas: { supra: 'motivo' },                // chaves: supra, sub, icdas
  versaoApp }
```

- **Resposta do servidor:** `{ ok: true, dados }` ou `{ ok: false, codigo, mensagem, definitivo }`. Códigos: `SESSAO` (não definitivo), `DESATIVADO`, `NEGADO`, `DADOS`, `NAO_ENCONTRADO`, `CODIGO` (definitivos). No cliente, falha de rede vira `REDE` (não definitivo).

---

### Task 1: Repositório e esquema dental

**Files:**
- Create: `package.json`, `.gitignore`, `app/js/esquema.js`
- Test: `testes/esquema.test.js`

**Interfaces:**
- Produces (`app/js/esquema.js`):
  - `DENTES: number[]`: os 28, na ordem 17..11, 21..27, 47..41, 31..37
  - `ehSuperior(d): boolean`, `faceInterna(d): 'P'|'L'`
  - `sitiosDaFace(d, face): string[]`: `['D', face, 'M']` nos quadrantes 1 e 4, `['M', face, 'D']` nos quadrantes 2 e 3
  - `chaveSitio(d, face, sitio): string`
  - `sitiosDoDente(d): {dente, face, sitio, chave}[]`: 6 itens, primeiro a vestibular e depois a interna
  - `sequenciaPeriograma(dentes): {dente, face, sitio, chave}[]`: superior V (17→27), superior P, inferior V (47→37), inferior L; pula `a` e `x`
  - `examinavel(estado): boolean` (`p` ou `d`)
  - `CODIGO_ESTADO = { p: 1, a: 0, d: 2, x: 9 }`, `CICLO_ESTADO = ['p', 'a', 'd', 'x']`
  - `FACES_ICDAS = ['V', 'M', 'O', 'D', 'L']`, `VALORES_PERIO = [0..12]`
  - `dentesPadrao(): {[d]: 'p'}`

- [ ] **Step 1:** `git init` na raiz `COORTE/`. Criar `.gitignore` (`node_modules/`, `ref/`, `servidor/gerado/`, `.clasp.json`, `test-results/`) e `package.json` com `"type": "module"`, `"scripts": { "test": "node --test testes/" }` e devDependencies `fake-indexeddb`, `playwright-core`. Rodar `npm install`.
- [ ] **Step 2: Write the failing test** `testes/esquema.test.js`:

```js
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as E from '../app/js/esquema.js';
test('28 dentes na ordem da ficha', () => {
  assert.equal(E.DENTES.length, 28);
  assert.deepEqual(E.DENTES.slice(0, 8), [17,16,15,14,13,12,11,21]);
  assert.deepEqual(E.DENTES.slice(-2), [36,37]);
});
test('ordem dos sítios segue a tabela impressa', () => {
  assert.deepEqual(E.sitiosDaFace(16, 'V'), ['D','V','M']);
  assert.deepEqual(E.sitiosDaFace(21, 'V'), ['M','V','D']);
  assert.deepEqual(E.sitiosDaFace(36, 'L'), ['M','L','D']);
  assert.equal(E.faceInterna(26), 'P'); assert.equal(E.faceInterna(46), 'L');
});
test('sequência completa tem 168 sítios e começa em 17_V_D', () => {
  const s = E.sequenciaPeriograma(E.dentesPadrao());
  assert.equal(s.length, 168);
  assert.deepEqual(s.slice(0, 4).map(x => x.chave), ['17_V_D','17_V_V','17_V_M','16_V_D']);
  assert.equal(s[42].chave, '17_P_D');      // começa a palatina depois de 14 dentes × 3
  assert.equal(s[84].chave, '47_V_D');
  assert.equal(s[167].chave, '37_L_D');
});
test('ausente e não examinável são pulados; decíduo não', () => {
  const d = { ...E.dentesPadrao(), 17: 'a', 16: 'x', 15: 'd' };
  const s = E.sequenciaPeriograma(d);
  assert.equal(s.length, 168 - 12);
  assert.equal(s[0].chave, '15_V_D');
});
```

- [ ] **Step 3:** Rodar `npm test`. Esperado: FAIL (módulo inexistente).
- [ ] **Step 4:** Implementar `app/js/esquema.js` com as exportações acima, sem dependências e sem acesso ao DOM (o arquivo também roda no Apps Script depois de montado).
- [ ] **Step 5:** Rodar `npm test`. Esperado: PASS.
- [ ] **Step 6:** Commit: `git add -A && git commit -m "feat: esquema dental da ficha da coorte"`

---

### Task 2: Resumos e tabulação de COLETAS

**Files:**
- Create: `app/js/resumos.js`, `app/js/tabulacao.js`
- Test: `testes/tabulacao.test.js`

**Interfaces:**
- Consumes: `esquema.js` (Task 1)
- Produces:
  - `calcularResumos(exame): { IPV_pct, ISG_pct, FRP_pct, SS_pct, PS_media, NIC_media, PS4mais, ICDAS_lesoes, ICDAS_ativas, restauradas, dentesPresentes }`
    - Percentuais: marcados ÷ (dentes examináveis × 6) × 100, com 1 casa decimal. `''` se não houver dente examinável ou se a seção estiver em `naoRealizadas`.
    - `PS_media` e `NIC_media`: média dos sítios preenchidos, com 2 casas. `PS4mais`: sítios com PS ≥ 4.
    - ICDAS: lesões = faces com `s ≥ 1`; ativas = lesões com `a === 'a'`; restauradas = faces com `r`. `dentesPresentes` = estados `p` ou `d`.
  - `colunasColetas(): string[]`, nesta ordem:
    1. Controle: `idExame, versao, atual, codigoPaciente, pacienteProvisorio, onda, dataExame, idadeMeses, sexo, aluno, examinador, anotador, latitude, longitude, precisaoGps, recebidoEm, versaoApp`
    2. `peso, altura, aparelhoOrto`
    3. Bloco `Q_` (vazio neste plano)
    4. `IPV_<chave>` × 168, `ISG_` × 168, `FRP_` × 168, `PS_` × 168, `NIC_` × 168, `SS_` × 168 (ordem de `DENTES` × `sitiosDoDente`)
    5. `ICDAS_<d>_<f>` × 140, `ATIV_` × 140, `REST_` × 140 (ordem de `DENTES` × `FACES_ICDAS`)
    6. As 11 chaves de `calcularResumos`
    7. `DENTE_<d>` × 28
    8. `naoRealizadas`
  - `linhaColetas(exame, meta): {[coluna]: valor}`. `meta = { idExame, versao, atual, codigoPaciente, pacienteProvisorio, onda, idadeMeses, sexo, aluno, recebidoEm }`. Regras de valor:
    - dente não examinável ou seção não realizada → `''`;
    - IPV/ISG/FRP/SS de dente examinável → `1` se marcado, senão `0`;
    - PS/NIC → o número, ou `''` se vazio;
    - ICDAS/ATIV/REST → o valor, ou `''`;
    - `DENTE_` → `CODIGO_ESTADO`;
    - `naoRealizadas` → JSON, ou `''` se vazio.

- [ ] **Step 1: Write the failing test** `testes/tabulacao.test.js`:

```js
test('1488 colunas únicas', () => { const c = colunasColetas(); assert.equal(c.length, 1488); assert.equal(new Set(c).size, 1488); });
test('linha usa 0/1 só no banco e vazio para ausente', () => {
  const ex = exameDeTeste({ dentes: { ...dentesPadrao(), 17: 'a' }, supra: { ipv: { '16_V_D': 1 }, isg: {}, frp: {} },
                            sub: { ps: { '16_V_D': 3 }, nic: { '16_V_D': 4 }, ss: { '16_V_D': 1 } } });
  const l = linhaColetas(ex, metaDeTeste());
  assert.equal(l.IPV_16_V_D, 1); assert.equal(l.IPV_16_V_M, 0); assert.equal(l.IPV_17_V_D, '');
  assert.equal(l.PS_16_V_D, 3); assert.equal(l.NIC_16_V_D, 4); assert.equal(l.SS_16_V_D, 1); assert.equal(l.PS_16_V_M, '');
  assert.equal(l.DENTE_17, 0); assert.equal(l.DENTE_16, 1);
  assert.equal(Object.keys(l).length, 1488);
});
test('resumos', () => {
  const r = calcularResumos(exameDeTeste({ supra: { ipv: { '16_V_D': 1, '16_V_V': 1, '16_V_M': 1 }, isg: {}, frp: {} } }));
  assert.equal(r.IPV_pct, 1.8);            // 3 / (28×6) = 1,79%
  assert.equal(r.dentesPresentes, 28);
});
test('seção não realizada fica vazia', () => {
  const l = linhaColetas(exameDeTeste({ naoRealizadas: { sub: 'paciente recusou' } }), metaDeTeste());
  assert.equal(l.PS_16_V_D, ''); assert.equal(l.SS_pct, ''); assert.match(l.naoRealizadas, /recusou/);
});
```

`exameDeTeste(sobrescrever)` e `metaDeTeste()` ficam num arquivo de apoio `testes/apoio.js`: um exame com os 28 dentes `p` e seções vazias, e uma meta com valores fixos. As tarefas seguintes reutilizam esse arquivo.

- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `resumos.js` e `tabulacao.js` (as mesmas restrições de Task 1: sem DOM, sem dependências além de `esquema.js`).
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: tabulação e resumos da planilha COLETAS`

---

### Task 3: Base do servidor (planilhas, log, rota, ambiente de teste)

**Files:**
- Create: `servidor/appsscript.json` (V8, fuso `America/Sao_Paulo`, `webapp: { executeAs: "USER_DEPLOYING", access: "ANYONE_ANONYMOUS" }`), `servidor/Api.gs`, `servidor/Planilhas.gs`, `servidor/Log.gs`, `tools/gas-falso.js`, `tools/carregar-servidor.js`, `tools/montar-servidor.js`, `tools/servidor-local.js`
- Test: `testes/servidor-base.test.js`

**Interfaces:**
- Produces:
  - `tools/montar-servidor.js`: grava `servidor/gerado/{Esquema,Resumos,Tabulacao}.gs` a partir dos módulos de `app/js/`, removendo `import` e o prefixo `export`. Script `npm run montar`. O `test` passa a rodar `montar` antes.
  - `carregarServidor({ agora? }) → { ctx, gas, chamar(acao, dados, token) → resposta }`. Roda `ctx.doPost({ postData: { contents } })` e devolve o JSON já convertido. `gas` expõe `planilhas()`, `emails` (enviados) e `lerAba(planilha, aba) → objetos`.
  - `tools/gas-falso.js`: adaptado de `ref/Ficha PED/tools/gas-falso.js`. Acrescenta `Utilities.computeDigest(SHA_256)` via `node:crypto`, `Utilities.getUuid`, `Utilities.base64Encode`, `MailApp.sendEmail`, `ContentService.createTextOutput().setMimeType()` e `getRange(...).insertColumnsAfter/getLastColumn`.
  - `Api.gs`:
    - `doPost(e)`: decodifica `{acao, token, dados}` e procura `ACOES[acao] = { fn, publica, perfil }`;
    - se não for pública: `usuarioDoToken_(token, acao)` (vem de Task 4; até lá, um stub em `Auth.gs` que lança `SESSAO`);
    - se `perfil === 'professor'`, exige esse perfil;
    - chama `fn(dados, usuario)` dentro de try/catch e responde sempre JSON;
    - `doGet()` → `{ ok: true, servico: 'coorte' }`;
    - `erro_(codigo, mensagem)` lança `Error('COORTE:' + JSON.stringify({ codigo, mensagem, definitivo: codigo !== 'SESSAO' }))`;
    - erros inesperados → `{ ok: false, codigo: 'INTERNO', definitivo: false }`, registrados no Log.
  - `Planilhas.gs`:
    - `planilhaSistema_()` e `planilhaColetas_()` criam na primeira vez ("Coorte · Sistema", "Coorte · Coletas") e guardam o id em ScriptProperties;
    - `CABECALHOS` contém as abas do SISTEMA, com as colunas da seção 7.1 do spec. `Usuarios` usa `idUsuario, nome, email, perfil, ativo, desativadoEm, hash, sal, codigoHash, codigoExpira, criadoEm`. `Pacientes` acrescenta `situacao` (`ativo|aguardando|recusado`), `criadoPor` e `criadoEm`. `Recebidos` usa `recebidoEm, idEnvio, idUsuario, json, resultado`;
    - a aba `Ondas` nasce com o ano corrente ativo; COLETAS nasce com `colunasColetas()`;
    - `lerTabela_(sh) → objetos`, `acrescentarObjeto_(sh, obj)` (grava pela posição do cabeçalho, como texto puro, igual a `acrescentarLinha_` da Ficha PED), `atualizarObjeto_(sh, numeroLinha, parcial)`;
    - `garantirColunas_(sh, colunas)` acrescenta no fim as colunas que faltarem.
  - `Log.gs`: `registrar_(idUsuario, acao, alvo, detalhe)`. Nunca lança exceção.
  - `tools/servidor-local.js`: `npm run dev` serve `app/` em `http://localhost:8080` e `POST /api` → `doPost`, com banco persistido em `test-results/banco-local.json`. `config.js` usa `/api` quando `location.hostname === 'localhost'`.

- [ ] **Step 1: Write the failing test**: `doGet` responde `servico: 'coorte'`; ação desconhecida → `{ ok:false, codigo:'DADOS' }`; a primeira chamada cria as duas planilhas com todas as abas do spec; COLETAS tem 1488 colunas; ação protegida sem token → `codigo:'SESSAO', definitivo:false`.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar os arquivos acima.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS. Rodar `npm run dev` e abrir `http://localhost:8080/api` (GET). Esperado: JSON com `servico`.
- [ ] **Step 5:** Commit: `feat: base do servidor Apps Script e ambiente local`

---

### Task 4: Contas, senhas e sessões

**Files:**
- Create: `servidor/Auth.gs`
- Test: `testes/servidor-auth.test.js`

**Interfaces:**
- Produces (ações; `→` = `dados` da resposta):
  - `ativarConta { email, codigo, senhaDerivada }` (pública) → `{ token, usuario: { idUsuario, nome, email, perfil } }`. O código vale 7 dias e só uma vez.
  - `login { email, senhaDerivada }` (pública) → mesmo formato. Falha → `NEGADO` com "E-mail ou senha incorretos.", a mesma mensagem para e-mail inexistente.
  - `criarUsuario { nome, email, perfil }` (professor) → `{ usuario, codigo }`. Envia e-mail com o código e o link do app (`URL_APP` em ScriptProperties). E-mail repetido → `DADOS`.
  - `novoCodigo { idUsuario }` (professor) → `{ codigo }`. Também reenvia o e-mail.
  - `desativarUsuario { idUsuario }` (professor) → `{ ok: true }`. Grava `desativadoEm`.
  - `listarUsuarios {}` (professor) → `usuario[]` com `ativo`, sem hash.
  - `usuarioDoToken_(token, acao) → usuario`:
    - procura `Sessoes.tokenHash = sha256(token)`, verifica a expiração e renova `ultimoUso` e `expiraEm` (+30 dias);
    - usuário desativado → `DESATIVADO`, **exceto** `acao === 'enviarExame'` (Task 6 confere a data).
  - `criarPrimeiroProfessor(email, nome) → codigo`: rodado pelo dono no editor do Apps Script. Só funciona se não existir nenhum professor.
  - `hashServidor_(senhaDerivada, sal) → hex(sha256(sal + senhaDerivada))`. `sal` = 16 bytes aleatórios. O código de acesso é guardado como `sha256`.

- [ ] **Step 1: Write the failing tests**:
  - primeiro professor → ativar → login com a mesma senha derivada dá token;
  - senha errada → `NEGADO`;
  - código usado duas vezes → `CODIGO`;
  - código vencido (passar `agora` +8 dias em `carregarServidor`) → `CODIGO`;
  - aluno chamando `criarUsuario` → `NEGADO`;
  - `criarUsuario` registra 1 e-mail em `gas.emails` com o código no corpo;
  - token vencido (+31 dias sem uso) → `SESSAO`;
  - desativado: `listarUsuarios` → `DESATIVADO`, mas `usuarioDoToken_(t, 'enviarExame')` devolve o usuário;
  - a aba `Usuarios` não contém a senha derivada em texto.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `Auth.gs` com `LockService` nas gravações.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: contas com código de acesso, senha e sessão`

---

### Task 5: Pacientes e sincronização

**Files:**
- Create: `servidor/Pacientes.gs`
- Test: `testes/servidor-pacientes.test.js`

**Interfaces:**
- Produces:
  - `cadastrarPaciente { paciente }` (professor) → `{ codigo }`. `paciente` traz os campos da aba `Pacientes`. Obrigatórios: `nome` e `nascimento` (`AAAA-MM-DD`). `situacao = 'ativo'`.
  - `sincronizar {}` (qualquer perfil) → `{ usuario, onda, servidorEm, pacientes, usuarios, meusExames }`:
    - `pacientes`: `situacao ≠ 'recusado'`, campos `{ codigo, nome, nascimento, sexo, whatsapp, responsavel, telefoneResponsavel, escola, turma, situacao }`;
    - `usuarios`: ativos, `{ idUsuario, nome }`, para os campos examinador e anotador;
    - `meusExames`: do usuário, a partir de COLETAS (`atual = 1`), `{ idExame, codigoPaciente, dataExame, recebidoEm, IPV_pct, ISG_pct, PS_media, ICDAS_lesoes }`;
    - registra `sincronizar` no Log.
  - `novoCodigoPaciente_() → 'XXXX-XXXX'` único na aba.
  - `idadeMeses_(nascimento, dataExame) → number|''`.
- [ ] **Step 1: Write the failing tests**:
  - professor cadastra → aparece em `sincronizar` de um aluno;
  - aluno chamando `cadastrarPaciente` → `NEGADO`;
  - `idadeMeses_('2012-03-15', '2026-03-14') === 167`, e `'2026-03-15'` → 168;
  - `sincronizar` não devolve pacientes `recusado`.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `Pacientes.gs`.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: cadastro de pacientes e sincronização`

---

### Task 6: Recebimento do exame

**Files:**
- Create: `servidor/Exames.gs`
- Test: `testes/servidor-exames.test.js`

**Interfaces:**
- Consumes: `linhaColetas`, `colunasColetas` (Task 2); `usuarioDoToken_` (Task 4); `novoCodigoPaciente_`, `idadeMeses_` (Task 5)
- Produces:
  - `enviarExame { envio }` → `{ idExame, codigoPaciente, repetido: boolean }`. Ordem obrigatória:
    1. Gravar em `Recebidos` (JSON bruto, `resultado = 'recebido'`) antes de validar.
    2. `LockService`. Se o `idEnvio` já tiver `resultado = 'gravado'` em `Recebidos`, devolver o resultado anterior com `repetido: true`.
    3. `validarEnvio_(envio)`:
       - formatos de `idExame`, `idEnvio`, `dataExame` e código;
       - `envio.idUsuario` igual ao do token (salvo importação, item 4);
       - usuário desativado só passa se `envio.iniciadoEm < desativadoEm`;
       - paciente existe, ou o envio traz `pacienteNovo`;
       - valores do periograma inteiros de 0 a 12;
       - violação → `DADOS`.
    4. `pacienteNovo` (código `P-XXXX-XXXX` vindo do aparelho): se o código ainda não existe em `Pacientes`, cria a linha com `situacao = 'aguardando'`; se já existe, reaproveita.
    5. Gravar a linha em COLETAS por cabeçalho (`garantirColunas_` antes), com `versao = 1`, `atual = 1`, `aluno = idUsuario`, `pacienteProvisorio = 1|0`, `idadeMeses` e `sexo` do cadastro do paciente.
    6. Atualizar `Recebidos.resultado = 'gravado'` e o Log `enviar exame`.
  - `importarBackup { itens: envio[] }` (professor) → `{ resultados: [{ idEnvio, ok, idExame?, codigo?, mensagem? }] }`. Cada item passa pelo mesmo caminho, com o autor = `envio.idUsuario` (que precisa existir) e o Log `importar backup`.

- [ ] **Step 1: Write the failing tests**:
  - envio válido → 1 linha em COLETAS e 1 em `Recebidos`, `gravado`;
  - **mesmo `idEnvio` enviado 2× → 1 linha em COLETAS e o mesmo `idExame`, `repetido: true`** (Review Focus 2);
  - envio com `PS = 13` → `DADOS`, mas ainda existe em `Recebidos` com `resultado` contendo o erro;
  - `pacienteNovo` → paciente `aguardando` criado e `pacienteProvisorio = 1`;
  - dois exames com o mesmo `pacienteNovo` → um só paciente;
  - COLETAS não contém o nome do paciente em nenhuma célula;
  - usuário desativado depois de `iniciadoEm` → aceito; exame iniciado depois → `DADOS`;
  - `importarBackup` de 2 itens (1 já enviado) → 2 `ok` e nenhuma duplicata.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `Exames.gs`.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: recebimento idempotente de exames com cópia bruta`

---

### Task 7: Banco no aparelho, API e login (cliente)

**Files:**
- Create: `app/js/config.js`, `app/js/db.js`, `app/js/api.js`, `app/js/auth.js`
- Test: `testes/auth.test.js` (com `import 'fake-indexeddb/auto'` e `fetch` substituído por uma função que chama `carregarServidor().chamar`)

**Interfaces:**
- Produces:
  - `config.js`: `CONFIG = { urlApi, versao: '1.0.0', horasBloqueio: 12, intervaloSincMs: 60000 }`, mais as listas `ICDAS`, `ATIVIDADE`, `RESTAURACOES` e `CORES` copiadas de `ref/Ficha PED/src/JsDados.html`. Em `CORES`, acrescentar `frp: '#7048e8'` e `ss: '#e03131'`.
  - `db.js`:
    - `abrirBanco(): Promise<IDBDatabase>` (nome `coorte`, versão 1), com os stores `contas` (keyPath `email`), `rascunhos` (keyPath `idExame`, índice `email`), `fila` (keyPath `idEnvio`, índice `email`) e `cache` (keyPath `chave`);
    - `obter(store, chave)`, `gravar(store, valor)`, `remover(store, chave)`, `listarPorEmail(store, email)`, `pedirPersistencia(): Promise<boolean>`;
    - qualquer falha de gravação rejeita a Promise. Nada é engolido.
  - `api.js`:
    - `chamar(acao, dados, token?): Promise<dados>`: POST `text/plain` com timeout de 30 s;
    - lança `ErroApi { codigo, mensagem, definitivo }`. Falha de rede ou timeout → `codigo 'REDE', definitivo false`.
  - `auth.js` (conta = `{ email, idUsuario, nome, perfil, token, verificador, salLocal, ultimoUso, precisaLogin, desativado }`):
    - `derivarSenha(email, senha): Promise<hex>`: PBKDF2-SHA-256, 100000 iterações, sal `'coorte-ufsm:' + email.toLowerCase()`, 32 bytes;
    - `ativarConta(email, codigo, senha)` e `entrarOnline(email, senha)` chamam o servidor e gravam a conta com `verificador = sha256(salLocal + derivada)`;
    - `entrarOffline(email, senha)` confere o verificador. Senha errada ou conta inexistente no aparelho → `Error('SENHA_OFFLINE')`;
    - `contaAtual()`, `definirContaAtual(email)`, `sair()` (só esquece a conta atual em `cache`, chave `contaAtual`; não apaga nada da fila nem dos rascunhos);
    - `exigeSenha(conta, agora): boolean` (mais de `horasBloqueio` desde `ultimoUso`), `registrarUso(conta)`.

- [ ] **Step 1: Write the failing tests**:
  - ativar online → `entrarOffline` com a mesma senha funciona e com outra lança `SENHA_OFFLINE`;
  - `exigeSenha` é falso com 11 h e verdadeiro com 13 h;
  - `chamar` com `fetch` que rejeita → `ErroApi` `REDE` não definitivo;
  - `sair()` mantém o registro em `fila`;
  - a senha derivada nunca é gravada no IndexedDB (varrer o store `contas`).
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar os quatro módulos.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: banco local, cliente da API e login online/offline`

---

### Task 8: Fila de envio, sincronização e cópia de segurança

**Files:**
- Create: `app/js/fila.js`
- Test: `testes/fila.test.js`

**Interfaces:**
- Consumes: `db.js`, `api.js`, `auth.js` (Task 7)
- Produces:
  - `adicionarAFila(envio): Promise`: item `{ idEnvio, email, envio, criadoEm, erro: '' }`.
  - `itensDaFila(email): Promise<item[]>`.
  - `enviarFila(conta): Promise<{ enviados, pendentes, erros }>`:
    - processa em ordem de `criadoEm`, só os itens de `conta.email`, com `conta.token`;
    - sucesso → remove o item;
    - `REDE`/`INTERNO` → para e mantém;
    - `SESSAO` → marca `conta.precisaLogin = true`, para e mantém;
    - outro erro definitivo → grava `item.erro = mensagem` e segue para o próximo;
    - chamadas concorrentes reutilizam a mesma Promise.
  - `sincronizar(conta): Promise<{ fila, atualizado: boolean }>`: `enviarFila` e depois a ação `sincronizar`, gravada em `cache` com a chave `${email}:sinc`. Com `DESATIVADO`:
    - fila vazia → apaga `${email}:sinc` e marca `conta.desativado`;
    - fila com itens → mantém tudo.
  - `dadosSincronizados(email): Promise<retorno de sincronizar | null>`.
  - `iniciarCicloSincronizacao(obterConta, aoAtualizar)`: dispara ao iniciar, no evento `online`, a cada `CONFIG.intervaloSincMs` enquanto houver fila e por `sincronizarAgora()`. Retorna `{ sincronizarAgora, parar }`.
  - `gerarBackup(email): Promise<{ nomeArquivo, conteudo }>`:
    - `conteudo` = JSON `{ tipo: 'coorte-backup', versao: 1, geradoEm, email, fila: envio[], rascunhos: exame[] }`;
    - nome `coorte-backup-<email>-<AAAAMMDD-HHmm>.json`.
  - `descartarItem(idEnvio)`: só a UI chama, depois de confirmação dupla.

- [ ] **Step 1: Write the failing tests** (com `fake-indexeddb` e `fetch` ligado ao `carregarServidor`):
  - 3 itens, rede cai no 2º → 1 enviado, 2 pendentes, ordem preservada;
  - **token vencido com 2 itens → `precisaLogin`, 2 continuam na fila; depois de `entrarOnline`, `enviarFila` envia os 2** (Review Focus 1);
  - **contas A e B no mesmo banco: `enviarFila(A)` envia só os de A, com o token de A (conferir o `idUsuario` em `Recebidos`); os de B continuam** (Review Focus 4);
  - item com erro definitivo fica com `erro` preenchido e não bloqueia os seguintes;
  - `gerarBackup` contém fila e rascunhos daquele e-mail;
  - `importarBackup` com esse conteúdo grava sem duplicar.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `fila.js`.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: fila de envio, sincronização e cópia de segurança`

---

### Task 9: Casca do app instalável (offline, login, início)

**Files:**
- Create: `app/index.html`, `app/manifest.webmanifest`, `app/sw.js`, `app/icones/` (192 e 512 px, a partir de `ref/Ficha PED/assets/logo-ufsm.png` ou de um ícone neutro), `app/css/app.css` (partindo de `ref/Ficha PED/src/Styles.html`), `app/js/app.js`, `app/js/telas/login.js`, `app/js/telas/inicio.js`, `.github/workflows/pages.yml`
- Test: verificação manual (abaixo). A automação vem em Task 16.

**Interfaces:**
- Consumes: Tasks 7 e 8
- Produces:
  - `sw.js`:
    - `const VERSAO = CONFIG.versao` (repetida no arquivo);
    - pré-cache de todos os arquivos de `app/` (lista explícita `ARQUIVOS`);
    - "cache primeiro" para GET da mesma origem, sem interceptar o POST da API;
    - nova versão → `postMessage({ tipo: 'nova-versao' })`, e `skipWaiting` só quando a página pedir.
  - `app.js`:
    - `navegar(nomeTela, parametros)`: cada tela exporta `render(container, ctx)`, com `ctx = { conta, navegar, sinc, avisar(texto, tipo) }`, em que `sinc` é o retorno de `iniciarCicloSincronizacao` (`sinc.sincronizarAgora()`);
    - barra fixa no topo com "N exames aguardando envio" e o botão "Enviar agora";
    - aviso "Nova versão disponível — Atualizar";
    - `beforeunload` com fila > 0 → confirmação do navegador;
    - pede `pedirPersistencia()` no primeiro login. Se negado, mostra o aviso fixo "Este navegador pode apagar dados guardados. Envie os exames assim que tiver internet.";
    - com `conta.precisaLogin`, abre o login com o e-mail preenchido e o texto "Sua sessão venceu. Entre de novo para enviar os exames guardados.".
  - `login.js`: abas "Entrar" e "Primeiro acesso" (e-mail + código + senha + confirmação). Sem rede, tenta `entrarOffline`. Com várias contas no aparelho, lista para escolher.
  - `inicio.js`:
    - botões "Novo exame", "Meus exames" e "Área do professor" (só professor);
    - contador "Meus exames: N (M nesta onda)", a partir de `meusExames` mais a fila;
    - rascunhos em andamento com "Continuar";
    - "Baixar cópia de segurança" (`gerarBackup` → download);
    - "Sair".
  - `pages.yml`: em push na `main`, `actions/upload-pages-artifact` com `path: app` e `actions/deploy-pages`.

- [ ] **Step 1:** Implementar os arquivos.
- [ ] **Step 2:** `npm run dev`. No Chrome, em `http://localhost:8080`:
  - criar o primeiro professor (o `servidor-local` expõe `node tools/servidor-local.js --primeiro-professor email nome`, que imprime o código);
  - fazer o primeiro acesso.

  Esperado: a tela inicial com o nome.
- [ ] **Step 3:** DevTools → Application: o service worker está ativo. Marcar Network → Offline, recarregar e fechar e reabrir a aba. Esperado: o app abre na tela inicial. Sair e entrar offline com a mesma senha. Esperado: entra. Com senha errada. Esperado: "Senha incorreta".
- [ ] **Step 4:** `npm test` (nada quebrou). Commit: `feat: app instalável com funcionamento offline e login`

---

### Task 10: Exame: rascunho, identificação, dentes, questionário e envio

**Files:**
- Create: `app/js/exame.js`, `app/js/gps.js`, `app/js/telas/escolher-paciente.js`, `app/js/telas/exame.js`, `app/js/telas/exame-identificacao.js`, `app/js/telas/exame-dentes.js`, `app/js/telas/exame-revisar.js`
- Test: `testes/exame.test.js`

**Interfaces:**
- Consumes: `esquema.js`, `db.js`, `fila.js`
- Produces:
  - `exame.js`:
    - `novoExame({ conta, paciente | pacienteNovo, onda }): exame`: gera `idExame` e `idEnvio`, `dataExame` = hoje, `dentes = dentesPadrao()`, seções vazias, `codigoPaciente` = `paciente.codigo` ou `'P-' + código` gerado;
    - `salvarRascunho(exame): Promise<void>`: atualiza `atualizadoEm` e **rejeita se a gravação falhar**;
    - `rascunhosDe(email)`, `descartarRascunho(idExame)`;
    - `pendencias(exame): string[]`: "Peso não preenchido", "Altura não preenchida", "Examinador não informado", "Supragengival vazio" (se nada marcado e não houver `naoRealizadas.supra`), idem para "Subgengival" e "ICDAS". São avisos, **não bloqueiam**;
    - `finalizarExame(exame): Promise<void>`: `adicionarAFila(exame)` primeiro e só depois `descartarRascunho`. Se a fila falhar, o rascunho fica.
  - `gps.js`: `capturarLocalizacao(geo = navigator.geolocation, timeoutMs = 15000): Promise<{ lat, lng, precisao } | null>`. Erro, negação ou timeout → `null`, sem lançar.
  - `telas/exame.js`:
    - container com as abas Identificação · Dentes · Questionário · Supragengival · Subgengival · ICDAS · Revisar;
    - cada alteração chama `salvarRascunho` com debounce de 300 ms e mostra "Salvo no aparelho ✓";
    - em falha, mostra **"NÃO SALVO NO APARELHO"** em vermelho e tenta de novo a cada alteração;
    - a aba Questionário só mostra "Aplicar questionário — em breve";
    - as abas Supragengival, Subgengival e ICDAS têm "Marcar como não realizado" (com motivo).
  - `escolher-paciente.js`: busca por nome ou código nos pacientes de `dadosSincronizados`, mais "Paciente não está na lista" → formulário `pacienteNovo` (nome e nascimento obrigatórios; sexo, WhatsApp, responsável, telefone do responsável e escola).
  - `exame-identificacao.js`:
    - campos data, examinador e anotador (`<select>` com os usuários e a opção "Outro" com texto), peso (kg), altura (cm), aparelho ortodôntico (Não/Sim);
    - GPS capturado ao abrir o exame pela primeira vez, com o estado "Localização registrada" ou "Sem localização".
  - `exame-dentes.js`: grade dos 28 dentes. O toque cicla `CICLO_ESTADO`, com rótulo e cor por estado (ausente riscado, decíduo com o número do decíduo).
  - `exame-revisar.js`: resumo de `calcularResumos`, lista de `pendencias` e o botão "Enviar". Ao enviar: `finalizarExame`, `sincronizarAgora()`, volta ao início com "Exame guardado. Será enviado quando houver internet." ou "Exame enviado." conforme o resultado.

- [ ] **Step 1: Write the failing tests**:
  - `novoExame` com `pacienteNovo` → código casa com `/^P-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/`;
  - **`salvarRascunho` com `db.gravar` forçado a falhar → a Promise rejeita** (Review Focus 3);
  - `finalizarExame` → o item está na fila e o rascunho sumiu;
  - `finalizarExame` com a fila forçada a falhar → o rascunho continua;
  - `capturarLocalizacao` com geo falso que chama o callback de erro → `null`;
  - geo falso que nunca responde, com `timeoutMs = 50` → `null`;
  - `pendencias` de um exame vazio lista os seis avisos.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `exame.js`, `gps.js` e as telas.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS. Manual (`npm run dev`):
  - criar um exame para um provisório, recarregar a página no meio. Esperado: o "Continuar" retoma com os dados;
  - enviar offline. Esperado: contador 1;
  - voltar online. Esperado: contador 0 e uma linha na aba COLETAS do `test-results/banco-local.json`.
- [ ] **Step 5:** Commit: `feat: fluxo do exame com rascunho, GPS e envio pela fila`

---

### Task 11: Supragengival (IPV / ISG / FRP)

**Files:**
- Create: `app/js/supra.js`, `app/js/telas/exame-supra.js`
- Test: `testes/supra.test.js`

**Interfaces:**
- Consumes: `esquema.js` (`sitiosDoDente`, `examinavel`), `resumos.js`
- Produces:
  - `alternarMarca(exame, indice: 'ipv'|'isg'|'frp', chave): boolean`: devolve o novo estado e remove a chave ao desmarcar. Dente não examinável → não altera e devolve `false`.
  - Tela:
    - seletor fixo IPV (amarelo `CORES.placa`), ISG (vermelho `CORES.sangramento`), FRP (`CORES.frp`);
    - quatro faixas como na ficha (superior vestibular, superior palatina, inferior vestibular, inferior lingual), com o número do dente sobre cada grupo de 3 quadrados na ordem de `sitiosDaFace`;
    - quadrados de no mínimo 40 px e toque marca/desmarca o índice selecionado;
    - quadrado marcado em outro índice mostra um ponto pequeno da cor daquele índice;
    - dente não examinável aparece apagado;
    - rodapé com `IPV x% · ISG y% · FRP z%`.
- [ ] **Step 1: Write the failing tests**:
  - marcar e desmarcar `16_V_D` em IPV deixa `supra.ipv` vazio;
  - marcar em dente `a` não altera;
  - IPV e ISG no mesmo sítio são independentes.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `supra.js` e a tela.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS. Manual no Chrome em modo tablet (DevTools, 1024×768 e 768×1024): os 28 dentes cabem sem rolagem horizontal na largura de 1024 px; em 768 px a tela mostra uma arcada por vez, com troca por abas Superior/Inferior.
- [ ] **Step 5:** Commit: `feat: tela supragengival IPV/ISG/FRP`

---

### Task 12: Subgengival (PS / NIC / SS)

**Files:**
- Create: `app/js/periograma.js`, `app/js/telas/exame-sub.js`
- Test: `testes/periograma.test.js`

**Interfaces:**
- Consumes: `sequenciaPeriograma` (Task 1)
- Produces (`estado = { indice, campo: 'ps'|'nic' }`; a sequência é recalculada a partir de `exame.dentes` a cada render):
  - `criarEstadoPerio(sequencia, sub)`: começa no primeiro sítio sem PS. Tudo preenchido → `indice = sequencia.length`.
  - `digitar(estado, sequencia, sub, valor)`: grava `sub[campo][chave] = valor`. Com `ps`, passa a `nic` no mesmo sítio. Com `nic`, vai para `indice + 1`, campo `ps`.
  - `alternarSS(estado, sequencia, sub)`: alterna `sub.ss[chave]` do sítio do cursor e remove a chave ao desmarcar.
  - `voltar(estado)`: `nic` → `ps` no mesmo sítio; `ps` → sítio anterior, campo `nic`. No sítio 0 fica parado. Não apaga valores.
  - `irPara(estado, indice)`: vai ao sítio indicado, campo `ps`.
  - Tela:
    - tabela das 4 faixas no formato da ficha (dente, sítios D/V/M), cada célula `PS|NIC`;
    - célula do cursor com borda grossa e SS com fundo vermelho (`CORES.ss`);
    - a tabela rola sozinha para manter o cursor visível;
    - toque numa célula → `irPara`;
    - título "Dente 16 · Vestibular · sítio 5 de 168";
    - teclado fixo embaixo: `0 1 2 3 4` em botões grandes, `5+` abre uma faixa com `5…12` que se fecha depois do toque, mais `SS` e `⌫ Voltar`;
    - no fim da sequência: "Subgengival completo ✓".
- [ ] **Step 1: Write the failing tests**:
  - digitar 2, 3, 3, 5 → `ps['17_V_D'] = 2`, `nic['17_V_D'] = 3`, `ps['17_V_V'] = 3`, `nic['17_V_V'] = 5`, cursor no 3º sítio em `ps`;
  - SS no cursor e depois digitar → SS fica no sítio onde foi marcado;
  - `voltar` duas vezes a partir do sítio 2 em `ps` → sítio 1 em `ps`;
  - **preencher os sítios 0 a 5, `irPara(2)`, digitar 4 e 4 → sítio 2 = 4/4, cursor no sítio 3 e sítios 3 a 5 mantêm os valores antigos** (Review Focus 5);
  - dente marcado `a` depois de preenchido sai da sequência, e `criarEstadoPerio` não aponta para ele;
  - `digitar` com 12 é aceito.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `periograma.js` e a tela.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS. Manual: preencher os 168 sítios só pelo teclado, em modo tablet. O cursor nunca exige toque fora do teclado.
- [ ] **Step 5:** Commit: `feat: periograma por teclado com PS/NIC/SS`

---

### Task 13: ICDAS e restaurações

**Files:**
- Create: `app/js/odontograma.js` (portado de `ref/Ficha PED/src/JsOdontograma.html`), `app/js/telas/exame-icdas.js` (editor portado de `abrirEditor`/`renderEditor`/`gravarFace`/`moverEditor` em `ref/Ficha PED/src/JsApp.html`)
- Test: `testes/odontograma.test.js`

**Interfaces:**
- Consumes: `esquema.js`, `config.js` (`ICDAS`, `ATIVIDADE`, `RESTAURACOES`, `CORES`)
- Produces:
  - O port troca o `estado` global por um parâmetro `exame` e remove o que é de decíduo-por-posição. Aqui o decíduo vem do estado `d` em `exame.dentes`.
  - Funções: `valorIcdas(exame, d, f)`, `codigoIcdas(v)`, `corIcdas(v)`, `svgDente(exame, d, faceSelecionada?)` e `gravarFace(exame, d, f, v)` (remove a face vazia, como no original).
  - Observações por face ficam fora deste plano: o campo `obs` não é portado.
  - Tela: odontograma das 4 arcadas e editor em folha inferior (escore 0–6 com descrição, atividade desabilitada para vazio ou 0, restauração CIV/RC/AMG/RP, "Dente anterior / Próximo dente", "Limpar face"). Dentes `a`/`x` não abrem o editor.
- [ ] **Step 1: Write the failing tests**:
  - `codigoIcdas({ s: '2', a: 'a', r: '' }) === '2a'`;
  - `codigoIcdas({ s: '0', a: '', r: 'RC' }) === 'RC'`;
  - `gravarFace` com face vazia remove a chave do dente;
  - `corIcdas` de `s: '5'` → `CORES.icdas56`.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Fazer o port.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS. Manual: marcar 3 faces em 3 dentes e conferir os códigos no desenho e `ICDAS_lesoes` na aba Revisar.
- [ ] **Step 5:** Commit: `feat: ICDAS e restaurações portados da Ficha PED`

---

### Task 14: Meus exames

**Files:**
- Create: `app/js/telas/meus-exames.js`
- Test: `testes/meus-exames.test.js`

**Interfaces:**
- Consumes: `dadosSincronizados` e `itensDaFila` (Task 8)
- Produces:
  - `listaMeusExames(email): Promise<{ idExame, codigoPaciente, nomePaciente, dataExame, situacao: 'enviado'|'aguardando'|'erro', erro? }[]>`:
    - une `meusExames` do cache com a fila;
    - um item que está nos dois aparece só como `enviado`;
    - ordem: data decrescente;
    - o nome vem do cache de pacientes, ou do `pacienteNovo` do envio.
  - Tela:
    - lista com selo verde "Enviado", amarelo "Aguardando envio" ou vermelho "Erro: …" (este com "Descartar" e confirmação dupla);
    - toque num exame da fila abre o exame em modo leitura (as mesmas telas com `somenteLeitura: true`);
    - toque num exame enviado mostra os índices do resumo.
- [ ] **Step 1: Write the failing tests**:
  - 2 enviados + 1 na fila → 3 itens com as situações certas;
  - um item na fila e também em `meusExames` → aparece uma vez, `enviado`.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Acrescentar o parâmetro `somenteLeitura` a `telas/exame.js` (desabilita a edição e esconde "Enviar").
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: tela meus exames`

---

### Task 15: Área mínima do professor

**Files:**
- Create: `app/js/telas/professor.js`
- Test: verificação manual, mais um teste da leitura do arquivo em `testes/professor.test.js`

**Interfaces:**
- Consumes: as ações `criarUsuario`, `novoCodigo`, `desativarUsuario`, `listarUsuarios`, `cadastrarPaciente` e `importarBackup`
- Produces:
  - `lerArquivoBackup(texto): envio[]`: valida `tipo === 'coorte-backup'` e `versao === 1` e devolve `fila`. Arquivo inválido → `Error('Arquivo não é uma cópia de segurança da coorte.')`.
  - A tela tem três seções, todas exigindo conexão (sem rede: "É preciso internet para esta área."):
    - **Usuários:** lista com nome, e-mail, perfil e ativo. "Novo usuário" (nome, e-mail, perfil) mostra o código gerado na tela, além do e-mail enviado. "Novo código" e "Desativar" pedem confirmação.
    - **Cadastrar paciente:** formulário com os campos da aba `Pacientes`.
    - **Importar cópia de segurança:** escolher o `.json`, mostrar quantos exames há e enviar. Resultado por item.
- [ ] **Step 1: Write the failing test**: `lerArquivoBackup` com JSON válido devolve a fila; com `{ tipo: 'outro' }` lança a mensagem acima.
- [ ] **Step 2:** Rodar `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar `npm test`. Esperado: PASS. Manual: o professor cria um aluno, o aluno faz o primeiro acesso com o código, o professor desativa o aluno e o aluno, na próxima sincronização sem fila, perde o cache de pacientes.
- [ ] **Step 5:** Commit: `feat: área mínima do professor`

---

### Task 16: Teste ponta a ponta offline, implantação e guia

**Files:**
- Create: `tools/testar-e2e.js` (playwright-core com `channel: 'msedge'`, como `ref/Ficha PED/tools/testar-navegador.js`), `README.md`
- Modify: `package.json` (script `"e2e": "node tools/testar-e2e.js"`)

**Interfaces:**
- Consumes: tudo acima
- Produces:
  - `testar-e2e.js`:
    1. sobe `servidor-local` com banco limpo e cria o professor e um aluno;
    2. o aluno faz o primeiro acesso e espera o service worker;
    3. `context.setOffline(true)` e recarrega;
    4. **confere que o app abriu**;
    5. cria um provisório e preenche identificação, 1 dente ausente, 2 IPV, 6 sítios do periograma (com 1 SS) e 1 face ICDAS;
    6. fecha e reabre a página e confere que o rascunho continua;
    7. envia e confere "1 exame aguardando envio";
    8. `setOffline(false)` e espera o contador zerar;
    9. lê COLETAS do banco local e confere os valores (`IPV_16_V_D = 1`, `DENTE_17 = 0`, `SS_...= 1`, `pacienteProvisorio = 1`);
    10. reenvia o mesmo envio via API e confere que continua 1 linha.

    Sai com código ≠ 0 em qualquer falha.
  - `README.md`, em português, para o professor:
    1. criar a conta Gmail do projeto;
    2. `npm install -g @google/clasp`, `clasp login`, `clasp create --type webapp --rootDir servidor`;
    3. `npm run montar && clasp push`;
    4. implantar o App da Web com "Executar como: eu" e "Acesso: qualquer pessoa", e copiar o link `/exec` para `CONFIG.urlApi`;
    5. em Configurações do projeto → Propriedades do script, definir `URL_APP` com o link do Pages;
    6. no editor, rodar `criarPrimeiroProfessor('email', 'nome')` e anotar o código;
    7. criar o repositório no GitHub (público), `git push` e ativar Pages com a origem "GitHub Actions";
    8. em cada tablet, abrir o link, fazer o primeiro acesso e instalar ("Adicionar à tela inicial");
    9. teste de campo: modo avião, abrir o app, fazer um exame, desligar o modo avião e conferir na planilha;
    10. a cada atualização, mudar `CONFIG.versao` e `VERSAO` em `sw.js`, `npm run montar && clasp push`, Gerenciar implantações → nova versão, e `git push`;
    11. "Nunca compartilhe as planilhas por link".

- [ ] **Step 1:** Escrever `tools/testar-e2e.js`.
- [ ] **Step 2:** Rodar `npm run e2e`. Esperado: termina com "E2E OK". Se falhar, corrigir a causa na tarefa de origem, sem enfraquecer o teste.
- [ ] **Step 3:** Escrever o `README.md`.
- [ ] **Step 4:** Rodar `npm test && npm run e2e`. Esperado: tudo passa.
- [ ] **Step 5:** Commit: `test: ponta a ponta offline e guia de implantação`
