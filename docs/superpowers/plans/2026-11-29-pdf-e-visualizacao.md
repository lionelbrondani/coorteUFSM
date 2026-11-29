# PDF da ficha, visualização de exames e periograma empilhado Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gerar a ficha em PDF igual à impressa e guardá-la com a coleta, abrir exames já enviados, empilhar PS/SS/NIC e usar as logos da Coorte e da UFSM.

**Architecture:** O aparelho escreve por cima do PDF original com `pdf-lib` e envia o PDF depois que o exame já foi confirmado; o servidor diz quais exames ainda não têm PDF (`temPdf`). Exames enviados são reconstruídos da linha de COLETAS e guardados em cópia local por conta.

**Tech Stack:** HTML/CSS/JS sem framework, IndexedDB, service worker, Apps Script (Sheets, Drive), `pdf-lib` 1.17 (copiada para `app/lib/`), `node --test`, `playwright-core` + Edge, `pdfjs-dist` (só testes).

**Spec:** `docs/superpowers/specs/2026-11-29-pdf-e-visualizacao-design.md`

## Global Constraints

- Custo zero, sem framework, sem CDN. Tudo o que o aparelho usa entra em `ARQUIVOS` do `sw.js` (`testes/sw.test.js` confere).
- Um problema no PDF nunca atrasa, bloqueia ou apaga uma coleta. O formato da fila não muda.
- Nome de paciente nunca em COLETAS, no nome do arquivo ou no Log. COLETAS continua com 1488 colunas.
- App novo com servidor antigo, e o contrário, continuam enviando exames.
- Código de nível superior em `servidor/*.gs` não lê valores de outro arquivo. Módulos compartilhados (`esquema`, `resumos`, `tabulacao`) sem DOM, com nomes globais únicos.
- Limite do PDF: 5 MB. Máximo de 3 PDFs por ciclo. Versão `1.1.0`.
- Textos em português. `npm test` verde ao fim de cada tarefa (hoje: 142 testes).
- Trabalhar na ramificação `pdf-e-visualizacao`. Sem `push`: publicar é decisão do professor.

## Review Focus

1. Nome muito longo, com acentos ou com emoji → o PDF sai, com o texto reduzido e `?` no que a fonte não tem (Tarefa 4).
2. Célula de COLETAS corrigida à mão (número em vez de texto, vazio, `abc`) → o exame abre; o valor inválido fica vazio (Tarefa 1).
3. Queda da rede no meio do envio do PDF → novo envio no próximo ciclo, um só arquivo no Drive (Tarefas 3 e 5).
4. Armazenamento cheio ao guardar a cópia local → o exame confirmado sai da fila mesmo assim (Tarefa 5).
5. Paciente apagado da aba Pacientes → o exame abre com o código e sem nome (Tarefa 2).

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `app/js/tabulacao.js` | + `exameDeLinha` |
| `servidor/Consultas.gs` (novo) | `obterExame_`, `listarExames_` |
| `servidor/Fichas.gs` (novo) | `salvarFichaPdf_`, `autorizarDrive` |
| `servidor/Planilhas.gs`, `Pacientes.gs`, `Api.gs` | aba `Fichas`, `temPdf`, rotas |
| `app/ficha/ficha-2026.pdf`, `app/lib/pdf-lib.esm.min.js` (novos) | modelo e biblioteca |
| `app/js/ficha-medidas.js` (novo) | posições no PDF |
| `app/js/ficha-pdf.js` (novo) | exame → bytes do PDF |
| `app/js/exames-locais.js` (novo) | cópia local e `carregarExame` |
| `app/js/fichas.js` (novo) | envio dos PDFs que faltam e download |
| `app/js/telas/ficha.js`, `ficha-html.js` (novos) | tela Ficha |
| `app/js/telas/professor-exames.js` (novo) | lista do professor |
| `app/js/telas/exame-sub.js`, `app/js/periograma.js` | periograma empilhado |
| `tools/gerar-logos.js` (substitui `gerar-icones.js`), `tools/gas-falso.js` | imagens; Drive falso |

---

### Task 1: Reconstruir o exame da linha de COLETAS

**Files:** Modify `app/js/tabulacao.js` · Test `testes/tabulacao.test.js`

**Interfaces:**
- Produces: `exameDeLinha(linha: object) → exame` com `idExame, codigoPaciente, onda, dataExame, examinador, anotador, peso, altura, aparelhoOrto, dentes, supra, sub, icdas, naoRealizadas, gps, idUsuario (= linha.aluno), versaoApp, pacienteNovo: null`.

- [ ] **Step 1: Testes que falham**

```js
const textoDe = l => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v == null ? '' : String(v)]));
const ida = ex => exameDeLinha(textoDe(linhaColetas(ex, metaDeTeste())));
test('exameDeLinha desfaz linhaColetas', () => {
  const ex = exameDeTeste({ dentes: { ...dentesPadrao(), 17: 'a', 16: 'd', 15: 'x' },
    supra: { ipv: { '14_V_D': 1 }, isg: { '46_L_M': 1 }, frp: {} },
    sub: { ps: { '14_V_D': 3, '14_V_V': 0 }, nic: { '14_V_D': 12 }, ss: { '14_V_D': 1 } },
    icdas: { 14: { O: { s: '2', a: 'a', r: '' }, V: { s: '', a: '', r: 'RC' } } } });
  const v = ida(ex);
  for (const c of ['dentes', 'supra', 'sub', 'icdas', 'naoRealizadas', 'gps', 'peso', 'altura', 'aparelhoOrto', 'dataExame', 'examinador', 'anotador', 'idExame', 'codigoPaciente']) assert.deepEqual(v[c], ex[c], c);
  assert.deepEqual(calcularResumos(v), calcularResumos(ex));
});
test('exameDeLinha mantém seções não realizadas', () => {
  assert.deepEqual(ida(exameDeTeste({ naoRealizadas: { sub: 'recusou' } })).naoRealizadas, { sub: 'recusou' });
});
test('exameDeLinha: valor inválido ou numérico na planilha', () => {
  const l = textoDe(linhaColetas(exameDeTeste(), metaDeTeste()));
  Object.assign(l, { PS_16_V_D: 'abc', PS_16_V_V: 4, PS_16_V_M: '99', ICDAS_16_O: '9', DENTE_17: '', naoRealizadas: '{quebrado' });
  const v = exameDeLinha(l);
  assert.deepEqual(v.sub.ps, { '16_V_V': 4 });
  assert.equal(v.icdas[16], undefined); assert.equal(v.dentes[17], 'x'); assert.deepEqual(v.naoRealizadas, {});
});
```

- [ ] **Step 2:** `npm test` → FAIL (`exameDeLinha` não existe).
- [ ] **Step 3:** Implementar. PS/NIC inteiros 0–12; marcas só quando `'1'`; `DENTE_n` fora de 1/0/2/9 → `'x'`; `peso`, `altura`, `aparelhoOrto` viram número ou `''`; face ICDAS só se `s` ou `r` válido; `gps` `null` sem latitude.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `git commit -m "feat(app): reconstruir exame a partir da linha de COLETAS"`

---

### Task 2: Servidor: abrir e listar exames, `temPdf`

**Files:** Create `servidor/Consultas.gs` · Modify `servidor/Planilhas.gs`, `Pacientes.gs`, `Api.gs` · Test `testes/servidor-consultas.test.js`

**Interfaces:**
- Consumes: `exameDeLinha`.
- Produces: aba `Fichas` `['idExame','codigoPaciente','onda','idArquivo','link','idUsuario','recebidoEm']`; `idsComFicha_() → { [idExame]: true }`; `garantirAbas_(ss)`; `linhaDeColetas_(idExame) → objeto | null`.
- Ações: `obterExame { idExame } → { exame, nomePaciente, temPdf }`; `listarExames {} → [{ idExame, codigoPaciente, nomePaciente, nomeAluno, onda, dataExame, recebidoEm, IPV_pct, ISG_pct, PS_media, ICDAS_lesoes, temPdf }]` (professor). `sincronizar.meusExames[]` ganha `temPdf: boolean`.

- [ ] **Step 1: Testes que falham** (cenário como em `servidor-exames.test.js`, com um segundo aluno e um exame enviado):
  - `obterExame` pelo autor e pelo professor: `exame.sub.ps` igual ao enviado, `nomePaciente === 'Maria Silva'`, `temPdf === false`.
  - por outro aluno → `codigo === 'NEGADO'`; `idExame` inexistente → `NAO_ENCONTRADO`; sem token → `SESSAO`.
  - Log: última linha `acao === 'abrir exame'`, `alvo === idExame`, sem `Maria`.
  - linha do paciente apagada → abre com `nomePaciente === ''`.
  - `listarExames`: professor recebe os exames dos dois alunos com `nomeAluno`; aluno → `NEGADO`; linha com `atual = 0` não aparece.
  - `sincronizar`: `meusExames[0].temPdf === false`; após acrescentar uma linha em `Fichas`, `true`.
  - banco antigo (aba `Fichas` removida de `gas.banco()`): qualquer ação recria a aba e nenhuma outra aba muda.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. `linhaDeColetas_` acha a linha por `lerColunas_(aba, ['idExame','atual'])` e lê só ela. `garantirAbas_` roda em `garantirPlanilhas_`, com trava, e só cria o que falta em `CABECALHOS`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `git commit -m "feat(servidor): abrir e listar exames; aba Fichas e temPdf"`

---

### Task 3: Servidor: guardar o PDF no Drive

**Files:** Create `servidor/Fichas.gs` · Modify `servidor/Api.gs`, `tools/gas-falso.js` · Test `testes/servidor-fichas.test.js`

**Interfaces:**
- Consumes: `linhaDeColetas_`, aba `Fichas`.
- Produces: ação `salvarFichaPdf { idExame, pdfBase64 } → { repetido: boolean }`; `autorizarDrive()` global; propriedade `FICHAS_PASTA_ID`.
- `gas-falso`: `DriveApp.createFolder/getFolderById`; pasta com `getId, getUrl, createFolder, getFoldersByName, getFilesByName, createFile`; arquivo com `getId, getUrl, getName`; `Utilities.base64Decode`, `Utilities.newBlob`; `gas.arquivos() → [{ pasta, nome, bytes }]`. Persistido no mesmo banco.

- [ ] **Step 1: Testes que falham** (`PDF = Buffer.from('%PDF-1.7 teste').toString('base64')`):
  - autor salva: um arquivo `2026-11-28_<codigoPaciente>_EXAME2345ABC.pdf` na subpasta da onda dentro de "Coorte · Fichas PDF"; linha em `Fichas` com `link`; `repetido === false`; `temPdf === true`.
  - segundo envio: `repetido === true`, um arquivo.
  - arquivo já existe no Drive e falta a linha em `Fichas` (queda no meio): novo envio reaproveita o arquivo e grava a linha; um arquivo.
  - outro aluno → `NEGADO`; exame inexistente → `NAO_ENCONTRADO`; base64 que não começa com `%PDF`, vazio ou acima de 5 MB → `DADOS`; nada gravado.
  - professor pode salvar.
  - `autorizarDrive()` cria a pasta uma vez e devolve o endereço; chamar de novo não cria outra.
  - nome do paciente ausente do nome do arquivo e do Log.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar, tudo dentro de `comTrava_`; validar o tamanho pelo comprimento do base64 antes de decodificar; Log `salvar ficha`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `git commit -m "feat(servidor): guardar a ficha em PDF no Drive"`

---

### Task 4: Gerar a ficha em PDF

**Files:** Create `app/ficha/ficha-2026.pdf`, `app/lib/pdf-lib.esm.min.js`, `app/js/ficha-medidas.js`, `app/js/ficha-pdf.js` · Modify `app/js/odontograma.js` (exportar `geometria`), `app/sw.js`, `package.json` (dev: `pdf-lib`, `pdfjs-dist`), `tools/servidor-local.js` (tipo `.pdf`) · Test `testes/ficha-pdf.test.js`

**Interfaces:**
- Produces: `gerarFichaPdf(exame, { nome, modelo: Uint8Array }) → Promise<Uint8Array>`; `nomeArquivoFicha(exame) → 'AAAA-MM-DD_CODIGO_idExame.pdf'`; `modeloDaOnda(onda) → 'ficha/ficha-2026.pdf'`; `celula(pagina, chave, linha) → { x1, y1, x2, y2 }`.

Medidas (pontos, origem embaixo à esquerda, página 841,92 × 595,2):

```js
X1 = [80.4,96.7,113,129.6,145.4,161.3,177.4,193.4,209.8,226.1,242.2,258.5,274.8,291.1,307.4,323.8,340.1,356.6,373.4,389.8,406.3,422.6,439,455.5,471.8,490.3,508.8,523.9,543.6,559.9,576.7,593,609.4,625.9,644.4,662.9,681.4,699.8,718.3,737,754.8,772.3,789.8];
Y1 = [397.9,380.6,364.1,346.8,329.5,312.5,295.2,277.9,260.6,243.4,226.1,208.8,191.5,174.5,157.2,139.9,122.6,105.4,88.1];
X2 = [80.2,96.5,112.8,129.1,144.7,160.3,176.2,192.2,208.3,224.4,240.5,256.3,272.6,289,305,321.6,337.9,354.2,371.5,388.3,404.6,421.4,438,454.3,470.9,489.6,507.8,523.2,542.9,559.2,575.8,592.3,608.4,625,643.4,661.9,680.6,699.4,717.8,736.6,754.3,771.8,789.6];
Y2 = [481.4,463.2,445.2,427,409,391,372.7,354.7,336.5,318.5,300.5,282.2,264.2,246,228,209.8,191.8,173.8,155.5];
// primeira linha de dados (índice em Y) de cada face; as 3 seguidas são IPV/ISG/FRP ou PS/SS/NIC
LINHAS = { supV: 2, supP: 6, infV: 11, infL: 15 };
// página 3: imagem 2141×590 px em x=70.6, y=278.1, 700.2×193.2 pt; pixels da imagem
CAIXAS_X = [[34,168],[180,314],[325,456],[469,601],[613,747],[758,892],[902,1035],[1119,1249],[1262,1393],[1407,1537],[1552,1681],[1696,1826],[1841,1970],[1985,2115]];
CAIXAS_Y = { sup: [95,219], inf: [349,471] };
// cabeçalho p.1: nome (72,474) até x=391; barras da data em x=479.1 e 490.4, y=472.3; examinador (107,459.5) até 390;
// anotador (447,459.5) até 731; peso (70,445) até 204; altura (247,445) até 388; X em (503.5,443) Não e (548.5,443) Sim
```

- [ ] **Step 1:** Copiar o modelo com `cp ref/Ficha*Adolescentes*.pdf app/ficha/ficha-2026.pdf` (o nome original usa Unicode decomposto), `npm i -D pdf-lib pdfjs-dist`, copiar `pdf-lib.esm.min.js` e a licença MIT. Acrescentar tudo a `ARQUIVOS`.
- [ ] **Step 2: Testes que falham** (auxiliar `textos(bytes, pagina) → [{ str, x, y }]` com pdfjs, ignorando os itens do modelo em branco):
  - 3 páginas; `nomeArquivoFicha` = `2026-11-28_ABCD-2345_EXAME2345ABC.pdf`.
  - `PS 16_V_D = 12`, `NIC = 4`, `SS = 1`: cada texto fica dentro de `celula(2, '16_V_D', 'PS' | 'NIC' | 'SS')`; o mesmo para `IPV 37_L_D = 1` e `0` em sítio examinável não marcado.
  - PS não medido: célula vazia. Dente 17 ausente: nenhuma célula do 17 tem texto; a página tem um traço a mais. Decíduo: um `d` junto ao número.
  - seção `sub` não realizada: página 2 sem números e com `Não realizado: recusou`.
  - ICDAS `16 O 2a` dentro da caixa do 16 na página 3; face `D` com `RC/5i` também.
  - cabeçalho: `28/11/2026`, examinador, `X` em Não com `aparelhoOrto: 0`, em Sim com `1`, nenhum com `''`.
  - `nome = 'Ção '.repeat(40) + '😀 ł'`: não lança; a largura do texto cabe antes de x=391 e contém `?`.
  - dois PDFs do mesmo exame têm o mesmo texto e posições.
- [ ] **Step 3:** `npm test` → FAIL.
- [ ] **Step 4:** Implementar com fontes padrão Times e Helvetica, `import()` da biblioteca sob demanda. Data: escrever DD, MM e AAAA em volta das barras impressas (o teste aceita a junção por x). Não tocar em datas de criação do PDF além de fixá-las em `exame.dataExame`.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6: Conferência visual.** Gerar em `test-results/` três fichas (cheia, com ausentes/decíduo/não examinável, com seção não realizada), abrir com o Read (PDF) e ajustar até que todo valor fique centralizado na casa. Entregar a ficha cheia ao professor.
- [ ] **Step 7:** `git commit -m "feat(app): gerar a ficha preenchida em PDF"`

---

### Task 5: Cópia local e envio dos PDFs que faltam

**Files:** Create `app/js/exames-locais.js`, `app/js/fichas.js` · Modify `app/js/fila.js`, `app/sw.js` · Test `testes/exames-locais.test.js`, `testes/fichas.test.js`

**Interfaces:**
- Consumes: `gerarFichaPdf`, `modeloDaOnda`, ações das Tarefas 2 e 3.
- Produces: `guardarExame(email, exame, nome)`, `exameGuardado(email, idExame) → { exame, nome } | null`, `apagarExamesGuardados(email)`; `carregarExame(conta, idExame, { guardar = true }) → { exame, nome, origem: 'servidor' | 'aparelho' }` (lança `Error('SEM_COPIA')`); `enviarFichasPendentes(conta, { gerar, limite = 3 }) → { enviadas, falhas }`; `baixarFicha(exame, nome)`.

- [ ] **Step 1: Testes que falham**
  - ao confirmar `enviarExame`, o item sai da fila e `exameGuardado` devolve o exame com o nome.
  - gravação da cópia falha (simulada) → a fila esvazia mesmo assim.
  - contas A e B: B não lê a cópia de A. `DESATIVADO` apaga só as cópias daquela conta.
  - `carregarExame`: servidor responde → `origem 'servidor'` e cópia atualizada; rede fora com cópia → `'aparelho'`; rede fora sem cópia → `SEM_COPIA`; `guardar: false` não grava; rascunho ou item da fila abrem sem rede.
  - `enviarFichasPendentes`: 5 exames sem PDF → envia 3 e o cache marca `temPdf: true` neles; segunda chamada envia 2; terceira não chama a rede.
  - rede cai em `salvarFichaPdf` → falha contada; a próxima chamada envia e há um só arquivo.
  - `temPdf` ausente (servidor antigo) → nenhuma chamada.
  - `gerar` lança → os outros exames continuam e a fila de exames fica intacta.
  - `SESSAO` → `precisaLogin: true` e para.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. Chave `exame:<email>:<idExame>` na loja `cache`, com o campo `email`; sem mudar a versão do IndexedDB. No ciclo, `enviarFichasPendentes` roda **depois** de `avisar(resultado)` e seus erros só vão ao `console.error`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `git commit -m "feat(app): cópia local dos exames e envio dos PDFs pendentes"`

---

### Task 6: Tela Ficha e Meus exames

**Files:** Create `app/js/telas/ficha.js`, `app/js/telas/ficha-html.js` · Modify `app/js/app.js`, `app/js/telas/meus-exames.js`, `app/js/meus-exames.js`, `app/css/app.css`, `app/sw.js` · Test `testes/ficha-html.test.js`

**Interfaces:**
- Consumes: `carregarExame`, `baixarFicha`.
- Produces: `fichaHtml(exame, { nome }) → string`; `tabelaSupraHtml(exame)`, `tabelaSubHtml(exame)`; tela `ficha` com parâmetros `{ idExame, voltar: 'meus-exames' | 'professor-exames', guardar }`.

- [ ] **Step 1: Testes que falham** de `fichaHtml`: ordem cabeçalho → IPV/ISG/FRP → PS/SS/NIC → ICDAS → índices; o valor PS de `16_V_D` está em `[data-linha="PS"][data-chave="16_V_D"]`; dente ausente com classe `apagado`; seção não realizada mostra o motivo; nome `<b>x</b>` escapado; `0` aparece como `0`, não vazio.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. Estados da tela: "Carregando…"; sem cópia e sem rede: `Este exame precisa de internet para abrir.`; falha do PDF: aviso de erro, tela intacta. Aviso "Cópia guardada no aparelho" quando `origem` é `'aparelho'`. Em Meus exames, tocar em qualquer item abre a tela Ficha; selo `PDF pendente` quando `temPdf === false`.
- [ ] **Step 4:** `npm test` → PASS; capturas em 1024×768 e 390×844 em `test-results/`, sem rolagem horizontal da página (as tabelas rolam dentro do próprio quadro).
- [ ] **Step 5:** `git commit -m "feat(app): tela da ficha e abertura dos exames enviados"`

---

### Task 7: Professor: todos os exames

**Files:** Create `app/js/telas/professor-exames.js` · Modify `app/js/app.js`, `app/js/telas/professor.js`, `app/sw.js`, `app/css/app.css` · Test `testes/professor-exames.test.js`

**Interfaces:** Produces `filtrarExames(lista, { texto, onda, aluno }) → lista` (nome ou código, sem diferenciar acentos e maiúsculas; mais recentes primeiro).

- [ ] **Step 1: Testes que falham** de `filtrarExames`: `'joao'` acha `João`; código parcial; onda e aluno combinados; filtro vazio devolve tudo em ordem decrescente de data.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. Botão "Exames" na Área do professor; tocar abre `ficha` com `guardar: false`. Sem internet: `É preciso internet para esta área.` Sessão vencida: o mesmo tratamento de `professor.js`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `git commit -m "feat(app): professor vê todos os exames"`

---

### Task 8: Periograma empilhado

**Files:** Modify `app/js/telas/exame-sub.js`, `app/js/periograma.js`, `app/css/app.css` · Test `testes/periograma.test.js`

**Interfaces:** `irPara(estado, indice, campo = 'ps')`; `alternarSSDe(sub, chave)` (não usa o cursor). Células: `.sub-c[data-i][data-linha="PS"|"SS"|"NIC"]`; `.com-ss` só na célula SS.

- [ ] **Step 1: Testes que falham:** `irPara(e, 3, 'nic')` → `{ indice: 3, campo: 'nic' }`; `irPara(e, 3)` → `'ps'`; `alternarSSDe` marca e desmarca sem mudar o estado; a sequência de `digitar` não muda (testes atuais intactos).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar conforme §7 da spec: 3 linhas com rótulos PS, SS, NIC e letras dos sítios; a partir de 1000 px, 17→27 numa linha; abaixo, duas metades. O cursor fica na célula PS ou NIC. `.sub-c` com no mínimo 30 px de altura. Contêiner do exame até 1400 px de largura.
- [ ] **Step 4:** `npm test` → PASS; capturas em 1024×768, 768×1024 e 390×844: `12` legível, letras e números alinhados, cursor acima do teclado, sem rolagem horizontal.
- [ ] **Step 5:** `git commit -m "feat(app): periograma com PS, SS e NIC empilhados"`

---

### Task 9: Logos e webapp

**Files:** Create `tools/gerar-logos.js`, `app/icones/logo-coorte.png`, `app/icones/logo-ufsm.png`, `app/js/offline.js` · Delete `tools/gerar-icones.js` · Modify `app/icones/icone-*.png`, `app/index.html`, `app/manifest.webmanifest`, `app/css/app.css`, `app/sw.js`, `app/js/telas/login.js`, `app/js/telas/inicio.js` · Test `testes/logos.test.js`, `testes/offline.test.js`

**Interfaces:** `prontoOffline({ caches, controlador, versao, total }) → Promise<boolean>`.

- [ ] **Step 1: Testes que falham:** os PNGs existem com 192×192 e 512×512 (ler o IHDR); `logo-ufsm.png` ≤ 60 KB; `prontoOffline` verdadeiro só com controlador e cache da versão atual com todos os arquivos.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** `gerar-logos.js`: ler a imagem da Coorte do modelo (objeto 276×239; recorte x 67–251, y 41–132, com margem), reduzir a da UFSM a 256 px e compor os ícones com a logo da Coorte sobre branco, pelo canvas do Edge (`playwright-core`). Cabeçalho branco com as duas logos e `alt` "Coorte de Adolescentes" e "Universidade Federal de Santa Maria"; login com as duas maiores; `theme_color` `#ffffff`; contraste do indicador de rede ajustado.
- [ ] **Step 4:** Início mostra `Pronto para usar sem internet ✓` ou `Preparando o uso sem internet…`. Textos tratam a instalação como opcional; o aviso do iPhone/iPad fica.
- [ ] **Step 5:** `npm test` → PASS; capturas do login e do início em 1024×768 e 390×844.
- [ ] **Step 6:** `git commit -m "feat(app): logos da Coorte e da UFSM; indicador de uso sem internet"`

---

### Task 10: Ponta a ponta, versão e guia

**Files:** Modify `tools/testar-e2e.js`, `tools/servidor-local.js` (se preciso), `app/js/config.js`, `app/sw.js`, `README.md`

- [ ] **Step 1:** Estender o e2e: depois da fila zerar, um PDF no Drive falso e uma linha em `Fichas`; abrir o exame online pela tela Ficha e conferir o PS do 16; desligar a rede, recarregar e abrir de novo; baixar o PDF e conferir `%PDF`; o professor lista e abre o mesmo exame. Trocar os seletores antigos do periograma.
- [ ] **Step 2:** `npm run e2e` → `E2E OK`. Corrigir o que falhar.
- [ ] **Step 3:** Versão `1.1.0` em `config.js` e `sw.js`.
- [ ] **Step 4:** README: seção "Atualizar para a versão 1.1.0" nesta ordem: enviar os exames pendentes → `npm run montar` e `clasp push` → no editor, executar `autorizarDrive` e aceitar a permissão → Implantar nova versão → publicar o app. Onde ficam os PDFs, quem os vê, como trocar o modelo numa onda nova e as logos; instalação opcional.
- [ ] **Step 5:** `npm test` e `npm run e2e` → tudo verde.
- [ ] **Step 6:** `git commit -m "feat: versão 1.1.0 com ficha em PDF e visualização de exames"`
