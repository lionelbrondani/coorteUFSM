# Identidade visual e organização das telas — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Versão 1.3.0 do app com a identidade visual dos posts da Coorte, topo com logo que volta ao início, tela inicial C, supragengival meio-termo 2 e área do professor em painel.

**Architecture:** Só o site muda (sem servidor, sem dados). Base visual nova em `app/css/app.css` (variáveis, fontes locais, botões, cartões-linha), um conjunto de ícones SVG embutido em `index.html` e usado por `app/js/icones.js`, e regras puras testáveis em módulos sem DOM (`roteamento.js`, `exame.js`, `util.js`). A área do professor é dividida em quatro telas pelo roteador de `app.js`.

**Tech Stack:** HTML/CSS/JS sem framework, ES modules, service worker; testes com `node --test`; Playwright + Edge para ponta a ponta e capturas; fontes Poppins e Bebas Neue (SIL OFL) em woff2.

**Spec:** `docs/superpowers/specs/2026-12-01-identidade-visual-design.md`

## Global Constraints

- Versão `1.3.0` em `app/js/config.js` (`CONFIG.versao`) e `app/sw.js` (`VERSAO`).
- Todo arquivo novo em `app/` entra em `ARQUIVOS` do `sw.js` (o teste `sw.test.js` confere). Nada de CDN.
- Cores: marinho `#1e4f8a`, marinho escuro `#163d6d`, fundo `#ebf3fe`, azul-claro `#c7e3ff` / `#dbe8f8`, azul médio `#a9bcd4`, texto `#1b2f4b`, suave `#5a6f8c`, sucesso `#2b9348` / `#1f6b3a`, perigo `#c92a2a`.
- Cores dos índices **não mudam**: IPV `#ffd43b`, ISG/SS `#e03131`, FRP `#7048e8` (`CORES` em `config.js`).
- Fontes: Poppins 400/500/600/700 no texto; Bebas Neue só na saudação da tela inicial e em "ÁREA DO PROFESSOR".
- Ícones: SVG de traço, uma cor (`currentColor`), nunca emoji.
- Toque mínimo de 44 px. Contraste de texto ≥ 4,5:1.
- Nenhuma mudança em `servidor/`, no PDF (`ficha-pdf.js`, `ficha-medidas.js`) ou no formato do exame.

## Review Focus

- Logo tocada durante um exame: o rascunho pendente precisa ser gravado antes de sair (o `pagehide` não dispara). Teste ponta a ponta: marcar algo, tocar na logo, voltar em "Continuar" e achar a marca.
- Logo tocada enquanto o envio está em andamento ("Enviando…"): não navega. Teste puro em `destinoDaLogo`.
- Professor sem internet ou com sessão vencida dentro de uma tela interna (usuários, pacientes, cópia): mesma mensagem de hoje, com caminho de volta. Coberto por manter a função `api()` atual num módulo comum.
- Nome vazio ou com espaços na saudação: não pode aparecer "OLÁ, !". Teste em `primeiroNome`.
- Aparelho que nunca sincronizou (sem onda e sem lista de pacientes): início sem "Onda", painel do professor com "—". Testes em `linhaDaFaixa` e no contador.

---

### Task 1: Logos sem fundo e ícone do app

**Files:**
- Modify: `tools/gerar-logos.js` (reescrever: entradas de `ref/`)
- Create: `app/icones/logo-coorte-branca.png`, `app/icones/sorriso.svg`
- Modify: `app/icones/logo-ufsm.png`, `app/icones/icone-192.png`, `app/icones/icone-512.png`
- Delete: `app/icones/logo-coorte.png`
- Modify: `app/manifest.webmanifest` (`theme_color` e `background_color` `#1e4f8a`)
- Test: `testes/logos.test.js`

**Interfaces:**
- Produces: `icones/logo-coorte-branca.png` (texto e sorriso brancos, fundo transparente, altura ≥ 150 px, ≤ 60 KB), `icones/logo-ufsm.png` (transparente, ≥ 200 px), `icones/sorriso.svg` (arco + ponto, `fill`/`stroke` `currentColor`).

- [ ] **Step 1: Testes que falham** em `testes/logos.test.js`: cantos de `logo-coorte-branca.png` com alfa 0 e algum pixel opaco branco (decodificar o PNG com `zlib.inflateSync` sobre os `IDAT`, filtros PNG); altura ≥ 150 e ≤ 60 KB; `logo-coorte.png` não existe; `sorriso.svg` contém `currentColor`; manifesto com `theme_color` `#1e4f8a`; ícones 192 e 512.
- [ ] **Step 2:** `node --test testes/logos.test.js` → FAIL (arquivo ausente).
- [ ] **Step 3:** Reescrever `tools/gerar-logos.js` (Edge via Playwright, canvas). Coorte: alfa = distância de cor ao marinho do fundo `rgb(30,79,138)` normalizada (0 no fundo, 255 no branco), cor branca; recortar margens; ampliar 3× com `imageSmoothingQuality='high'` e reforçar a borda do alfa com uma curva suave (smoothstep 0,15–0,85). UFSM: de `ref/ufsm png.png`, recortar e reduzir para 240 px. Ícones: quadrado `#1e4f8a`, sorriso branco do `sorriso.svg` centrado ocupando 62 % da largura. Rodar `node tools/gerar-logos.js`.
- [ ] **Step 4:** `node --test testes/logos.test.js` → PASS. Olhar as imagens geradas.
- [ ] **Step 5:** Commit `feat(app): logos da Coorte sem fundo e ícone com o sorriso`.

### Task 2: Base visual, topo e logo que volta ao início

**Files:**
- Create: `app/fontes/poppins-400.woff2`, `-500`, `-600`, `-700`, `app/fontes/bebas-neue-400.woff2`, `app/fontes/OFL.txt`
- Create: `app/js/icones.js`
- Modify: `app/index.html` (topo, conjunto de ícones, `theme-color`), `app/css/app.css` (reescrever a base), `app/js/app.js`, `app/js/roteamento.js`, `app/js/telas/exame-revisar.js` (marca de envio), `app/sw.js`, `app/js/config.js`
- Test: `testes/roteamento.test.js`, `testes/icones.test.js`, `testes/sw.test.js` (já existente)

**Interfaces:**
- Produces: `icone(nome: string, classe = ''): string` → `<svg class="ic {classe}" aria-hidden="true"><use href="#i-{nome}"/></svg>`; `NOMES_ICONES: string[]` = `['mais','lista','painel','pessoas','paciente','baixar','subir','sair','seta','voltar','nuvem','id','dente','buscar','pdf','supra','sub','icdas','revisar','fechar']`.
- Produces: `destinoDaLogo({ temConta: boolean, tela: string|null, enviando: boolean }): 'inicio'|null`.
- Produces: classe CSS `.linha-nav` (cartão-linha: `.linha-nav-ic`, `.linha-nav-texto` com `<b>` e `<span>`, seta), `.faixa-marinho`, `.bebas`, botões `.btn-pri`/`.btn-sec`/`.btn-perigo` com ícone, `.selo-face`.
- Produces: `document.body.dataset.enviando = '1'` durante o envio no Revisar (removido no fim, com sucesso ou erro).

- [ ] **Step 1: Testes que falham:**
  - `roteamento.test.js`: `destinoDaLogo({temConta:false, tela:'login', enviando:false}) === null`; com conta e tela `'exame'` → `'inicio'`; com `enviando:true` → `null`; com tela `'inicio'` → `'inicio'`.
  - `icones.test.js`: `icone('mais')` contém `href="#i-mais"` e `aria-hidden="true"`; todo nome de `NOMES_ICONES` tem `<symbol id="i-{nome}"` em `app/index.html`; todo `icone('x')` usado em `app/js/**/*.js` está em `NOMES_ICONES` (busca por regex `icone\('([a-z-]+)'`).
- [ ] **Step 2:** `node --test testes/roteamento.test.js testes/icones.test.js` → FAIL.
- [ ] **Step 3:** Implementar `destinoDaLogo` e `icones.js`; conjunto `<svg><symbol>` no `index.html` (traço 1,8, `fill="none"`, `stroke="currentColor"`).
- [ ] **Step 4:** Topo em `index.html`: `<a href="#" class="topo-marca" id="topo-marca" aria-label="Ir para o início">` com UFSM no círculo branco e `logo-coorte-branca.png` (alt "Coorte de Adolescentes"); `theme-color` `#1e4f8a`; aviso de persistência com botão fechar (`#fechar-persistencia`). Em `app.js`: clique no topo → `destinoDaLogo`; antes de navegar, `await` de um gancho `estado.antesDeSair` que a tela de exame registra (grava o rascunho pendente). Aviso de persistência: fechar grava `sessionStorage['coorte-aviso-persistencia']='fechado'` e não reaparece na sessão.
- [ ] **Step 5:** Reescrever `app.css`: `@font-face` das cinco fontes (`font-display: swap`), variáveis da paleta, corpo em Poppins, topo marinho, selo Online translúcido, cartões, botões (três tipos, ícone + texto, ≥ 48 px), `.linha-nav`, `.faixa-marinho` (cantos de baixo 32 px), avisos. Manter as classes que as telas já usam.
- [ ] **Step 6:** `exame-revisar.js`: marcar/desmarcar `document.body.dataset.enviando`.
- [ ] **Step 7:** `sw.js` e `config.js` em 1.3.0; fontes, `icones.js`, logos e `sorriso.svg` em `ARQUIVOS`. `npm test` → PASS.
- [ ] **Step 8:** Commit `feat(app): base visual da Coorte, ícones e logo que volta ao início`.

### Task 3: Tela inicial C

**Files:**
- Modify: `app/js/telas/inicio.js`, `app/js/util.js`
- Test: `testes/util.test.js` (novo)

**Interfaces:**
- Produces: `primeiroNome(nome: string): string` (primeira palavra, maiúsculas; vazio → `''`); `linhaDaFaixa(onda: string): string` → `'#vempracoorte · Onda 2026'` ou `'#vempracoorte'` sem onda.
- Consumes: `icone()`, `.faixa-marinho`, `.linha-nav` (Task 2).

- [ ] **Step 1: Testes que falham:** `primeiroNome('ana maria souza') === 'ANA'`; `primeiroNome('  ') === ''`; `primeiroNome(undefined) === ''`; `linhaDaFaixa('2026')` e `linhaDaFaixa('')`.
- [ ] **Step 2:** `node --test testes/util.test.js` → FAIL.
- [ ] **Step 3:** Implementar em `util.js`. Reescrever o HTML de `inicio.js` conforme o esboço C (seção 6.2 do spec): faixa com `linhaDaFaixa`, `OLÁ, {primeiroNome}!` (ou `OLÁ!` sem nome), linha "N exames feitos · M nesta onda", botão branco `data-ir="novo-exame"`, enfeite (círculo + `sorriso.svg` inline), `.linha-nav` para `meus-exames` e `professor` (só professor), "Exames em andamento" (mantém `data-continuar`), estado offline com ícone nuvem, rodapé com `#btn-backup` e `#btn-sair`. Manter os ids `#contador` e `#estado-offline` (o e2e e o app usam). A onda vem de `dadosSincronizados(email)`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat(app): tela inicial no estilo da Coorte`.

### Task 4: Exame — abas com ✓, supragengival meio-termo 2 e saída segura

**Files:**
- Modify: `app/js/exame.js`, `app/js/telas/exame.js`, `app/js/telas/exame-supra.js`, `app/css/app.css` (seções do exame)
- Test: `testes/exame.test.js`

**Interfaces:**
- Produces: `abasConcluidas(exame): Set<string>` com ids entre `'identificacao','supra','sub','icdas'`: identificação com peso, altura e examinador; supra/sub/icdas com marca (mesmas regras de `pendencias`) ou "não realizado".
- Consumes: `icone()`; `estado.antesDeSair` (Task 2) — a tela de exame registra `ctx.antesDeSair(() => salvarAgora())`.

- [ ] **Step 1: Testes que falham:** exame novo → conjunto vazio; com peso, altura, examinador → contém `'identificacao'`; uma marca IPV → `'supra'`; `naoRealizadas.sub` → `'sub'`; ICDAS com uma face → `'icdas'`.
- [ ] **Step 2:** `node --test testes/exame.test.js` → FAIL.
- [ ] **Step 3:** Implementar `abasConcluidas` reaproveitando `temMarca` e `icdasPreenchido`.
- [ ] **Step 4:** `telas/exame.js`: tirar `questionario` de `ABAS`; cada aba com ícone (`id`, `dente`, `supra`, `sub`, `icdas`, `revisar`) e `<span class="ok">✓</span>` quando concluída, redesenhando as abas a cada `alterar`; cartão do paciente no estilo novo; registrar `antesDeSair`.
- [ ] **Step 5:** `exame-supra.js` e CSS: cartão por dente (`.supra-dente` branco, borda `#a9bcd4`, cantos 8 px, espaço 3 px), número em faixa `#dbe8f8` no alto, quadros brancos com borda, título da face como selo marinho "Superior · vestibular". Sem mudar a marcação nem os `data-chave`.
- [ ] **Step 6:** Estilo novo nas abas Dentes, Subgengival, ICDAS e Revisar, só por CSS e ícones nos botões; teclado do periograma mantém os tamanhos.
- [ ] **Step 7:** `npm test` e `npm run e2e` → PASS.
- [ ] **Step 8:** Commit `feat(app): abas do exame com ✓ e supragengival em cartões`.

### Task 5: Área do professor em painel

**Files:**
- Create: `app/js/telas/professor-comum.js`, `app/js/telas/professor-usuarios.js`, `app/js/telas/professor-pacientes.js`, `app/js/telas/professor-backup.js`
- Modify: `app/js/telas/professor.js` (vira o painel), `app/js/telas/professor-exames.js` (voltar ao painel), `app/js/app.js` (rotas), `app/sw.js`, `tools/testar-e2e.js`
- Test: `testes/professor-painel.test.js` (novo), e2e

**Interfaces:**
- Produces: `prepararProfessor(container, ctx, titulo): { api(acao, dados), mensagemDe(e), sessaoVenceu(): boolean } | null` em `professor-comum.js` (null quando sem permissão ou sem internet, já desenhando a mensagem); `cabecalhoInterno(titulo): string` com o link "‹ Área do professor" (`data-ir="professor"`).
- Produces: `contagensDoPainel({ exames, usuarios, pacientes }): { exames: string, alunos: string, pacientes: string }` — número em texto, ou `'—'` quando a lista é `null`; alunos = perfil `aluno` ativos.
- Produces: rotas `professor-usuarios`, `professor-pacientes`, `professor-backup`.

- [ ] **Step 1: Testes que falham** (`professor-painel.test.js`): `contagensDoPainel({exames:[1,2], usuarios:[{perfil:'aluno',ativo:1},{perfil:'aluno',ativo:0},{perfil:'professor',ativo:1}], pacientes:null})` → `{exames:'2', alunos:'1', pacientes:'—'}`; tudo `null` → três `'—'`.
- [ ] **Step 2:** `node --test testes/professor-painel.test.js` → FAIL.
- [ ] **Step 3:** Extrair `api`, `mensagemDe`, sessão vencida, `telaSimples` para `professor-comum.js`. Mover as seções atuais para as três telas internas, sem mudar chamadas ao servidor nem textos de confirmação. `professor.js`: faixa marinho "ÁREA DO PROFESSOR" (Bebas), três números de `contagensDoPainel` (exames de `listarExames`, usuários de `listarUsuarios`, pacientes de `dadosSincronizados(email).pacientes`), quatro `.linha-nav` com `data-ir` `professor-exames`, `professor-usuarios`, `professor-pacientes`, `professor-backup`.
- [ ] **Step 4:** Rotas em `app.js`, arquivos em `ARQUIVOS`. E2E: trocar `#btn-exames` por `[data-ir=professor-exames]`.
- [ ] **Step 5:** `npm test` e `npm run e2e` → PASS.
- [ ] **Step 6:** Commit `feat(app): área do professor em painel`.

### Task 6: Demais telas no estilo novo

**Files:**
- Modify: `app/js/telas/login.js`, `app/js/telas/escolher-paciente.js`, `app/js/telas/meus-exames.js`, `app/js/telas/ficha.js`, `app/js/telas/professor-exames.js`, `app/css/app.css`

**Interfaces:**
- Consumes: `icone()`, classes da Task 2.

- [ ] **Step 1:** Login: faixa marinho com as duas logos maiores (UFSM no círculo), cartão com abas Entrar / Primeiro acesso; manter `name`s dos campos e `data-aba`.
- [ ] **Step 2:** Ícones nos botões: buscar, paciente (+), PDF, voltar, abrir ficha; manter ids e `data-*` usados pelo e2e (`#btn-novo`, `#form-novo`, `#btn-pdf`, `[data-id]`).
- [ ] **Step 3:** `npm test` e `npm run e2e` → PASS.
- [ ] **Step 4:** Commit `feat(app): login, pacientes, meus exames e ficha no estilo novo`.

### Task 7: Conferência e entrega

**Files:**
- Modify: `tools/testar-e2e.js` (logo durante o exame), `README.md` (seção de logos e versão)

- [ ] **Step 1:** E2E: no exame, marcar um IPV, tocar em `#topo-marca` imediatamente, conferir a tela inicial com "Exames em andamento", tocar "Continuar" e achar a marca.
- [ ] **Step 2:** Capturas de login, início (aluno e professor), cada aba do exame, painel e telas internas do professor, Meus exames e Ficha em 390×844, 768×1024 e 1024×768; conferir rolagem lateral (`scrollWidth > innerWidth`), textos cortados e contraste.
- [ ] **Step 3:** `npm test` e `npm run e2e` → PASS. README: como regenerar logos (`node tools/gerar-logos.js`).
- [ ] **Step 4:** Commit `test: conferência da 1.3.0`.
