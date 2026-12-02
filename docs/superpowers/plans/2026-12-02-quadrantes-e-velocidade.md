# Quadrantes, SS no cursor, voltar, excluir rascunho, lupa do ICDAS e velocidade — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Versão 1.4.0: exame por quadrante (com Boca toda), SS como passo do cursor, voltar do celular que pergunta, excluir exame em andamento, lupa no ICDAS e servidor/app mais rápidos.

**Architecture:** Regras novas em módulos puros e testáveis no Node (`periograma.js`, `esquema.js`, `quadrantes.js` novo, `voltar.js` novo); as telas (`exame-sub.js`, `exame-supra.js`, `exame-icdas.js`, `inicio.js`, `escolher-paciente.js`) só desenham e ligam eventos. No servidor, cortes de trabalho repetido em `Planilhas.gs`, `Api.gs` e `Auth.gs`, medidos por um contador de chamadas aos serviços do Google falsos. Nenhum formato de dado muda.

**Tech Stack:** HTML/CSS/JS sem framework, ES modules, service worker; Apps Script (V8); testes com `node --test` e servidor simulado (`tools/carregar-servidor.js`); ponta a ponta com Playwright + Edge (`npm run e2e`).

**Spec:** `docs/superpowers/specs/2026-12-01-quadrantes-e-velocidade-design.md`

## Global Constraints

- Trabalhar na ramificação `versao-1.4.0` (criada a partir de `main`). `tools/gas-falso.js` tem mudança local alheia (`deleteRows`): nunca adicionar ao commit; `git add` só com os arquivos da tarefa.
- Versão `1.4.0` em `app/js/config.js` (`CONFIG.versao`) e `app/sw.js` (`VERSAO`) — só na Task 12.
- Todo arquivo novo em `app/` entra em `ARQUIVOS` do `app/sw.js` na mesma tarefa que o cria (`testes/sw.test.js` confere).
- `app/js/esquema.js` é copiado para o Apps Script: só `export const` / `export function` no topo, sem imports, sem DOM, estilo `function () {}`.
- No Apps Script, código de nível superior não lê valores de outro arquivo; variável de arquivo com `var` (sem zona morta).
- Nenhuma mudança em rascunho, fila, colunas da COLETAS, `ficha-html.js`, `ficha-pdf.js`.
- Ícones SVG de traço com `icone()`; nada de emoji em botões (✓ já é usado como texto de estado).
- Toque mínimo de 44 px; cores dos índices não mudam (`CORES` em `config.js`).
- Textos visíveis em português do Brasil, no tom do app.
- O seletor de quadrante funciona também no modo somente leitura (só troca a vista; nada grava).
- Depois de cada tarefa: `npm test` verde. Tarefas que mexem em tela: `npm run e2e` termina com `E2E OK`.

## Review Focus

- Trocar de quadrante com o cursor no NIC de um sítio e voltar: o cursor está no mesmo NIC e nenhum valor some (e2e na Task 7).
- Quadrante com dente ausente, não examinável ou decíduo: ausentes saem da sequência, decíduo entra; quadrante sem nenhum dente examinável conta como completo (Task 6).
- Segundo voltar com o diálogo aberto e toque no botão "Sair do app" não criam guarda nova (senão o app nunca sai) (Task 10).
- Linhas da aba Sessoes apagadas entre a leitura e a renovação: a renovação grava na linha certa, achada de novo pelo `tokenHash` (Task 2).
- Exame enviado sem cópia no aparelho (aparelho novo, cópia apagada): "Ver ficha" busca no servidor e guarda a cópia (Task 3).

---

### Task 1: Servidor — planilha aberta uma vez e leituras agrupadas

**Files:**
- Modify: `servidor/Planilhas.gs` (`abrirOuCriar_`, `lerTabela_`, `lerColunas_`), `servidor/Api.gs` (`doPost`)
- Create: `testes/apoio-contagem.js`, `testes/servidor-velocidade.test.js`

**Interfaces:**
- Produces: `contarServicos(s) → { contagem: { openById, getValues, setValues, appendRow, flush, lock }, zerar() }` (em `testes/apoio-contagem.js`; `s` é o retorno de `carregarServidor`). Envolve `s.ctx.SpreadsheetApp.openById`/`flush`, `getRange(...).getValues/setValues` e `appendRow` das abas devolvidas por `getSheetByName`/`getSheets`, e `s.ctx.LockService.getScriptLock`. Base: o script de contagem usado na investigação (mesma técnica de embrulhar métodos).
- Produces (Apps Script): `esquecerPlanilhas_()`; `LACUNA_COLUNAS_ = 10`.

- [ ] **Step 1: Testes que falham** em `testes/servidor-velocidade.test.js`, com o cenário de `testes/servidor-exames.test.js` (professor, aluno, 1 paciente, 1 exame enviado), contando só o pedido medido:
  - `sincronizar abre cada planilha uma vez`: `openById === 2`; `getValues <= 13`.
  - `lerTabela_ lê a aba numa leitura só`: `s.avaliar("lerTabela_(abaSistema_('Pacientes'))")` → `getValues === 1`, mesmo resultado (`_linha` incluso) que antes.
  - `lerColunas_ devolve o mesmo que coluna a coluna`: na COLETAS, pedir `['idExame', 'recebidoEm', 'IPV_pct', 'naoExiste', 'atual']`; comparar com uma leitura de referência feita no teste (uma `getRange` por coluna, `''` para coluna inexistente, linhas totalmente vazias omitidas). `getValues === 3` (cabeçalho + 2 blocos).
- [ ] **Step 2:** `node --test testes/servidor-velocidade.test.js` → FAIL (`openById` 10, `getValues` 24).
- [ ] **Step 3:** Implementar:
  - `var planilhasAbertas_ = {};` e `esquecerPlanilhas_()` em `Planilhas.gs`; `abrirOuCriar_` devolve `planilhasAbertas_[chave]` se existir e guarda o que abrir/criar.
  - `doPost`: `esquecerPlanilhas_()` antes de `garantirPlanilhas_()`.
  - `lerTabela_`: uma `getRange(1, 1, n, sh.getLastColumn()).getValues()`; a 1ª linha é o cabeçalho (`map(String)`).
  - `lerColunas_`: algoritmo abaixo (saída idêntica à de hoje).

```
índices = nomes → cab.indexOf(nome)            // -1 = coluna inexistente
válidos = índices ≥ 0, sem repetir, em ordem crescente
blocos = agrupar válidos: novo bloco quando (índice − fim do bloco atual − 1) > LACUNA_COLUNAS_
para cada bloco: valores = getRange(2, início+1, n−1, fim−início+1).getValues()
valor(linha i, nome k) = índices[k] < 0 ? '' : texto_(valores do bloco de índices[k])[i][índices[k] − início]
```
- [ ] **Step 4:** `npm test` → tudo verde (inclusive os 269 de antes).
- [ ] **Step 5:** Commit `perf(servidor): planilha aberta uma vez por pedido e leituras agrupadas`.

### Task 2: Servidor — sessão sem trava na maioria dos pedidos

**Files:**
- Modify: `servidor/Auth.gs` (`usuarioDoToken_`; nova `renovarSessao_`)
- Test: `testes/servidor-velocidade.test.js`, `testes/servidor-auth.test.js`

**Interfaces:**
- Consumes: `contarServicos` (Task 1).
- Produces (Apps Script): `RENOVAR_SESSAO_MS = 3600 * 1000`; `renovarSessao_(tokenHash)` — dentro de `comTrava_`, relê Sessoes, acha a linha pelo `tokenHash` e grava `ultimoUso = agora`, `expiraEm = agora + VALIDADE_SESSAO_MS`; sem linha, não faz nada.

- [ ] **Step 1: Testes que falham** (relógio com `s.relogio.definir`):
  - `pedido dentro de 1 hora não regrava a sessão`: login em T0; `sincronizar` em T0+10 min → `lock === 0`, `flush === 0`, `setValues === 0`; `ultimoUso` da sessão igual ao do login.
  - `pedido depois de 1 hora renova a sessão`: `sincronizar` em T0+61 min → `ultimoUso` = T0+61 min e `expiraEm` = T0+61 min + 30 dias (ISO).
  - `sincronizar com exame: 2 aberturas e no máximo 11 leituras, sem trava` (cenário da Task 1, pedido dentro da hora).
  - `renovação acha a linha pelo tokenHash mesmo se as linhas mudaram`: dois logins (A e B); apagar a linha 2 de Sessoes (`deleteRow`); chamar `renovarSessao_(hashDeB)` → a linha de B tem o `ultimoUso` novo e nenhuma outra mudou.
  - Os testes existentes de sessão vencida (`SESSAO`) e conta desativada (`DESATIVADO`) continuam passando sem mudança.
- [ ] **Step 2:** `node --test testes/servidor-velocidade.test.js testes/servidor-auth.test.js` → FAIL.
- [ ] **Step 3:** `usuarioDoToken_` sem `comTrava_`: lê Sessoes e Usuarios; mesmas recusas de hoje; se `!(agora − Date.parse(sessao.ultimoUso) < RENOVAR_SESSAO_MS)` chama `renovarSessao_(hash)` (antes da checagem de `ativo`, como hoje).
- [ ] **Step 4:** `npm test` → verde.
- [ ] **Step 5:** Commit `perf(servidor): sessão regravada no máximo uma vez por hora, sem trava nos demais pedidos`.

### Task 3: App — "Ver ficha" pela cópia do aparelho

**Files:**
- Modify: `app/js/exames-locais.js` (`carregarExame`)
- Test: `testes/exames-locais.test.js`; `tools/testar-e2e.js` (passo 12)

**Interfaces:**
- Produces: `carregarExame(conta, idExame, { guardar })` com a mesma assinatura e retorno `{ exame, nome, origem: 'servidor' | 'aparelho' }`.

- [ ] **Step 1: Testes que falham** (substituem `carregarExame: servidor responde, atualiza a cópia`):
  - `exame enviado com cópia abre do aparelho sem chamar o servidor`: depois de `enviar(A)`, zerar `rede.chamadas`; `carregarExame` → `origem === 'aparelho'`, `nome === 'Maria Silva'`, `rede.chamadas` sem `'obterExame'`.
  - `exame enviado sem cópia busca no servidor e guarda`: `apagarExamesGuardados(A.email)`; mudar `PS_16_V_D` para 7 na COLETAS (como o teste antigo); `carregarExame` → `origem === 'servidor'`, `sub.ps['16_V_D'] === 7`; `exameGuardado` passa a existir com 7.
  - Os demais testes de `carregarExame` continuam como estão.
- [ ] **Step 2:** `node --test testes/exames-locais.test.js` → FAIL no primeiro.
- [ ] **Step 3:** Em `carregarExame`, depois do bloco `if (!jaEnviado)`, devolver a cópia (`exameGuardado`) com `origem: 'aparelho'` se existir; servidor só sem cópia.
- [ ] **Step 4:** Ajustar o passo 12 do e2e: `'Cópia guardada no aparelho'` agora aparece 1 vez; texto do passo `exame enviado aberto da cópia do aparelho; PDF baixado`. `npm test` e `npm run e2e` → verdes.
- [ ] **Step 5:** Commit `perf(app): ficha de exame enviado abre pela cópia do aparelho`.

### Task 4: App — lista de pacientes atualizada ao abrir "Novo exame"

**Files:**
- Modify: `app/js/telas/escolher-paciente.js`
- Test: `testes/escolher-paciente.test.js` (novo)

**Interfaces:**
- Produces: `precisaAtualizarLista({ dados, agora, online }) → boolean` e `IDADE_MAXIMA_LISTA_MS = 120000`, exportados de `escolher-paciente.js`.

- [ ] **Step 1: Testes que falham** (import dinâmico, como em `roteamento.test.js`):
  - offline → `false`; online sem `dados` → `true`; `servidorEm` há 3 min → `true`; há 1 min → `false`; `servidorEm` ausente ou inválido → `true`.
- [ ] **Step 2:** `node --test testes/escolher-paciente.test.js` → FAIL.
- [ ] **Step 3:** Implementar a função; no `render`, `dados` passa a `let`. Se `precisaAtualizarLista({ dados, agora: Date.now(), online: navigator.onLine })` e `ctx.sinc`: mostrar `<p class="ajuda" id="lista-estado" role="status">Atualizando a lista…</p>` no cartão da lista, chamar `ctx.sinc.sincronizarAgora()` sem esperar; ao terminar (com ou sem erro), se a tela ainda está montada (`container.isConnected` e `#busca` existe): reler `dadosSincronizados`, esconder o aviso e, se `modo === 'lista'`, chamar `pintar()` (mantém o texto da busca). Em `modo === 'novo'` não troca a tela.
- [ ] **Step 4:** `npm test` → verde; `npm run e2e` → `E2E OK`.
- [ ] **Step 5:** Commit `perf(app): lista de pacientes se atualiza ao abrir Novo exame`.

### Task 5: Periograma — SS como passo do cursor

**Files:**
- Modify: `app/js/periograma.js`, `app/js/telas/exame-sub.js`
- Test: `testes/periograma.test.js` (reescrever os testes de SS e os que dependem do avanço); `tools/testar-e2e.js` (passo 5)

**Interfaces:**
- Produces (todas em `periograma.js`; `estado = { indice, campo: 'ps' | 'nic' | 'ss' }`; o campo `ultimo` deixa de existir):
  - `criarEstadoPerio(sequencia, sub) → { indice, campo: 'ps' }` (sem mudança)
  - `digitar(estado, sequencia, sub, valor)`
  - `alternarSS(estado, sequencia, sub)` — alterna o SS do sítio do cursor; se `campo === 'ss'`, avança para `{ indice + 1, 'ps' }`
  - `alternarSSDe(sub, chave)` (sem mudança)
  - `sitioDoSS(estado, sequencia) → number` — `estado.indice` se existir sítio, senão `-1`
  - `voltar(estado)` — `ss → nic` do mesmo sítio; `nic → ps`; `ps` com `indice > 0` → `ss` do anterior (vale também no fim)
  - `irPara(estado, indice, campo = 'ps')` (sem mudança)

- [ ] **Step 1: Testes que falham** (tabela da seção 2 do spec):
  - `digitar 2, 3, 3, 5`: PS/NIC do 1º sítio, o 3 vira PS do 2º (sem SS no 1º), 5 é NIC do 2º; estado `{ indice: 1, campo: 'ss' }`; `ss` vazio.
  - `depois do NIC o cursor vai para a SS do mesmo sítio`: 2, 3 → `{ 0, 'ss' }`; `sitioDoSS === 0`.
  - `SS no passo SS marca e segue para o PS do próximo`: 2, 3, SS → `ss[seq[0].chave] === 1`, estado `{ 1, 'ps' }`.
  - `SS no PS ou no NIC marca o sítio do cursor e não move`: 2, SS → `ss[seq[0]]`, estado `{ 0, 'nic' }`.
  - `voltar passa pela SS`: 2, 3, 4 (PS do 2º) → voltar → `{ 1, 'ps' }`; voltar → `{ 0, 'ss' }`; voltar → `{ 0, 'nic' }`; voltar → `{ 0, 'ps' }`; voltar → `{ 0, 'ps' }`; nenhum valor apagado.
  - `último sítio: número no passo SS vai ao fim sem gravar`: digitar PS e NIC em todos os sítios (o número seguinte pula a SS); depois do último NIC o estado é `{ seq.length − 1, 'ss' }`; `digitar(…, 5)` → `indice === seq.length` e nenhum 5 gravado; `digitar` no fim não muda `sub`; `sitioDoSS === -1`; `alternarSS` no fim não muda `sub`; `voltar` no fim → `{ seq.length − 1, 'ss' }`.
  - Manter (ajustando o estado esperado ao passo SS): `corrigir o sítio 2 não apaga os sítios 3 a 5`, `dente marcado ausente sai da sequência`, `digitar aceita 12`, `irPara aceita o campo`, `alternarSSDe`.
- [ ] **Step 2:** `node --test testes/periograma.test.js` → FAIL.
- [ ] **Step 3:** Implementar em `periograma.js`. Em `exame-sub.js`: cursor também na casa SS (`c.SS.classList.toggle('cursor', aqui && estado.campo === 'ss')`); título termina em `PS`, `NIC` ou `SS`; tocar na casa SS que é a do cursor no passo SS age como a tecla SS (marca e segue); outra casa SS só alterna, sem mover.
- [ ] **Step 4:** e2e (passo 5): depois do 2º valor, conferir `.sub-c.cursor[data-linha=SS]` e o rótulo `/16 V D/` antes de tocar SS; os mesmos valores digitados continuam valendo. `npm test` e `npm run e2e` → verdes.
- [ ] **Step 5:** Commit `feat(app): SS como passo do cursor no subgengival`.

### Task 6: Quadrantes — base pura e seletor

**Files:**
- Modify: `app/js/esquema.js`, `app/css/app.css` (seletor), `app/sw.js` (`js/quadrantes.js` em `ARQUIVOS`)
- Create: `app/js/quadrantes.js`, `testes/quadrantes.test.js`
- Test: `testes/esquema.test.js`

**Interfaces:**
- Produces em `esquema.js`:
  - `QUADRANTES = [{ q: 1, dentes: [17, 16, 15, 14, 13, 12, 11] }, { q: 2, dentes: [21, 22, 23, 24, 25, 26, 27] }, { q: 3, dentes: [31, 32, 33, 34, 35, 36, 37] }, { q: 4, dentes: [47, 46, 45, 44, 43, 42, 41] }]`
  - `sequenciaQuadrante(dentes, q) → [{ dente, face, sitio, chave }]` — vestibular de cada dente examinável na ordem de `QUADRANTES`, depois a face interna, com `sitiosDaFace`.
- Produces em `quadrantes.js` (importa só `esquema.js`; `vista` é `1 | 2 | 3 | 4 | 'todos'`):
  - `TODOS = 'todos'`, `VISTAS = [1, 2, 3, 4, TODOS]`
  - `lerVista(texto) → vista` (de `data-quadrante`)
  - `dentesDaVista(vista) → number[]` (`TODOS` → `DENTES`)
  - `faixasDaVista(vista) → [{ titulo, face, metades: number[][] }]` — `TODOS`: as 4 de hoje (`'Superior · vestibular'`, `'Superior · palatina'`, `'Inferior · vestibular'`, `'Inferior · lingual'`, metades `[[17…11],[21…27]]` e `[[47…41],[31…37]]`); quadrante: `'Quadrante 2 · vestibular'` e `'Quadrante 2 · palatina'` (`lingual` nos 3 e 4), `metades: [dentes]`
  - `arcadasDaVista(vista) → [{ titulo, metades }]` — `TODOS`: `'Superior'` e `'Inferior'`; quadrante: `'Quadrante N'`
  - `sequenciaDaVista(dentes, vista)` — `TODOS` → `sequenciaPeriograma`
  - `quadranteCompleto(exame, q) → boolean` — todo sítio de `sequenciaQuadrante` com PS e NIC diferentes de `undefined`/`''`
  - `vistasCompletasSub(exame) → Set` — quadrantes completos, mais `TODOS` se os 4 estão
  - `vistaInicialSub(exame) → 1..4` — primeiro incompleto, senão 1
  - `vistaGuardada(aba, idExame) → vista | undefined`, `guardarVista(aba, idExame, vista)` — `Map` do módulo, chave `aba:idExame`
  - `seletorQuadrantesHtml(vista, completas = new Set()) → string` — `<div class="seletor-quadrantes" role="radiogroup" aria-label="Quadrante">` com 5 `<button type="button" role="radio" class="botao-quadrante[ ativo]" data-quadrante="1|…|todos" aria-checked>`: `<b>Q1</b><small>17–11</small>` (faixa = primeiro–último de `QUADRANTES`) ou `<b>Boca toda</b>`; `<span class="ok" aria-label="completo">✓</span>` quando em `completas`

- [ ] **Step 1: Testes que falham:**
  - `esquema`: `sequenciaQuadrante(dentesPadrao(), 1)` tem 42 sítios: começa `17_V_D, 17_V_V, 17_V_M`, `[21]` é `17_P_D`, termina `11_P_M`; Q4 começa `47_V_D` e o `[21]` é `47_L_D`; Q2 começa `21_V_M`; com `{17: 'a', 16: 'x', 15: 'd'}` o Q1 tem 24 sítios e começa `15_V_D`.
  - `quadrantes`: `faixasDaVista(TODOS)` tem 4 títulos de hoje; `faixasDaVista(3)[1]` → `{ titulo: 'Quadrante 3 · lingual', face: 'L', metades: [[31,…,37]] }`; `sequenciaDaVista(d, TODOS)` igual a `sequenciaPeriograma(d)`; `quadranteCompleto` falso com um NIC faltando e verdadeiro com PS e NIC em todos os sítios examináveis (SS vazio); Q com os 7 dentes ausentes → completo; `vistaInicialSub` com Q1 completo → 2, tudo completo → 1; `vistasCompletasSub` inclui `'todos'` só com os 4; `seletorQuadrantesHtml(2, new Set([1]))` tem 5 botões, `data-quadrante="2"` com `ativo` e `aria-checked="true"`, um `✓` no 1, texto `17–11`, `47–41` e `Boca toda`; `lerVista('todos') === 'todos'`, `lerVista('3') === 3`; `guardarVista('sub','E1',3)` → `vistaGuardada('sub','E1') === 3` e `vistaGuardada('supra','E1') === undefined`.
- [ ] **Step 2:** `node --test testes/esquema.test.js testes/quadrantes.test.js` → FAIL.
- [ ] **Step 3:** Implementar; CSS `.seletor-quadrantes` (grade de 5 colunas iguais, `gap: 6px`), `.botao-quadrante` (altura ≥ 52 px, borda `--azul-1`, `b` 17 px, `small` 11 px em linha própria; `.ativo` fundo `--marinho`, texto branco; `.ok` igual ao das abas). Em telas ≤ 380 px, `small` escondido. Não reutilizar a classe `.quadrantes` (é da aba Dentes).
- [ ] **Step 4:** `npm test` → verde (inclui `sw.test.js` e o servidor montado com o `esquema.js` novo).
- [ ] **Step 5:** Commit `feat(app): quadrantes no esquema e seletor de quadrante`.

### Task 7: Subgengival por quadrante

**Files:**
- Modify: `app/js/telas/exame-sub.js`, `app/css/app.css`
- Test: `tools/testar-e2e.js` (passo 5)

**Interfaces:**
- Consumes: Task 5 (periograma) e Task 6 (`seletorQuadrantesHtml`, `faixasDaVista`, `sequenciaDaVista`, `vistasCompletasSub`, `vistaInicialSub`, `vistaGuardada`, `guardarVista`, `lerVista`, `TODOS`).

- [ ] **Step 1:** Escrever no e2e (passo 5), antes de implementar: o Subgengival abre no Q1 (`.botao-quadrante.ativo[data-quadrante="1"]`); depois dos 12 valores, digitar o PS do sítio seguinte, tocar `[data-quadrante="2"]`, tocar `[data-quadrante="1"]` e conferir `.sub-c.cursor[data-linha=NIC]` no mesmo sítio e os valores intactos; tocar `[data-quadrante="3"]` e conferir que `.sub-num` inclui `'75'` (antes era conferido na boca toda); tocar `[data-quadrante="todos"]` e conferir 4 títulos de faixa.
- [ ] **Step 2:** `npm run e2e` → FAIL (sem seletor).
- [ ] **Step 3:** Em `exame-sub.js`: `vista = vistaGuardada('sub', idExame) ?? vistaInicialSub(exame)`; seletor no `.sub-fixo`, acima do título; tocar num botão → `guardarVista` e redesenhar a aba (`render` de novo). Faixas de `faixasDaVista(vista)`; sequência de `sequenciaDaVista`; mapa de cursores com chave `${idExame}:${vista}`. Títulos: em quadrante `Q2 · Dente 23 · Vestibular · sítio 4 de 42 · NIC`; fim `Quadrante 2 completo ✓ · escolha o próximo quadrante`; sem sítio `Nenhum dente examinável neste quadrante`; em `TODOS`, os textos de hoje. Após cada ação, atualizar os ✓ do seletor com `vistasCompletasSub(exame)`. CSS: com uma metade por faixa (quadrante), casas mais altas (`.perio.quadrante .sub-c { height: 44px; font-size: 18px; }`) e grade de 21 colunas na largura toda.
- [ ] **Step 4:** `npm test` e `npm run e2e` → verdes. Olhar uma captura do Subgengival em Q1 e em Boca toda (celular 390 px e tablet 1024 px) e conferir que o teclado não cobre a última linha.
- [ ] **Step 5:** Commit `feat(app): subgengival por quadrante, com boca toda`.

### Task 8: Supragengival por quadrante

**Files:**
- Modify: `app/js/telas/exame-supra.js`, `app/css/app.css`
- Test: `tools/testar-e2e.js` (passo 5)

**Interfaces:**
- Consumes: Task 6 (`seletorQuadrantesHtml`, `faixasDaVista`, `vistaGuardada`, `guardarVista`, `lerVista`).

- [ ] **Step 1:** e2e (passo 5): o Supragengival abre no Q1; antes de conferir as letras de `21_V_M` e `46_L_L`, tocar `[data-quadrante="todos"]`; conferir que no Q1 não existe `.supra-q[data-chave="21_V_M"]`.
- [ ] **Step 2:** `npm run e2e` → FAIL.
- [ ] **Step 3:** `vista = vistaGuardada('supra', idExame) ?? 1`; seletor no `.supra-fixo`, abaixo dos índices, no lugar de Superior/Inferior; faixas de `faixasDaVista(vista)`; tocar → `guardarVista` e redesenhar (o índice escolhido continua). Remover `.supra-abas-arcada`, `oculta-estreita` e a regra `@media (max-width: 899px)` que os usa; em quadrante, `.supra.quadrante .supra-q { height: 60px; }` e número do dente 15 px.
- [ ] **Step 4:** `npm test` e `npm run e2e` → verdes; captura em 390 px e 1024 px (Q1 e Boca toda).
- [ ] **Step 5:** Commit `feat(app): supragengival por quadrante, com boca toda`.

### Task 9: ICDAS por quadrante e lupa da legenda

**Files:**
- Modify: `app/js/telas/exame-icdas.js`, `app/js/odontograma.js`, `app/css/app.css`
- Test: `testes/odontograma.test.js`; `tools/testar-e2e.js` (passo 5)

**Interfaces:**
- Consumes: Task 6 (`seletorQuadrantesHtml`, `arcadasDaVista`, `dentesDaVista`, `vistaGuardada`, `guardarVista`, `lerVista`).
- Produces: `legendaIcdasHtml() → string` em `odontograma.js` — três blocos: "Escore ICDAS" (para cada `ICDAS`: amostra de cor `corIcdas({ s, a: '', r: '' })`, número e texto), "Atividade" (`ATIVIDADE`), "Restauração" (cada `RESTAURACOES`: amostra `CORES.restauracao`, código e texto); textos com `esc`.

- [ ] **Step 1: Testes que falham:** `legendaIcdasHtml()` contém os 7 textos de `ICDAS`, `'Ativa (a)'`, `'Inativa (i)'`, `'CIV'` e `'Cimento de ionômero de vidro'`, e a cor `CORES.icdas56`. No e2e (passo 5): o ICDAS abre no Q1; tocar `[data-legenda]` mostra `.icdas-legenda` com `'sombreamento em dentina'`; `[data-fechar-legenda]` fecha; com o editor do 16 aberto, a lupa abre a legenda e, ao fechar, `.icdas-folha` continua aberta.
- [ ] **Step 2:** `node --test testes/odontograma.test.js` e `npm run e2e` → FAIL.
- [ ] **Step 3:** `vista = vistaGuardada('icdas', idExame) ?? 1`; seletor no topo da aba (faixa fixa, `position: sticky` sob o topo); arcadas de `arcadasDaVista(vista)`; `lista()` = `dentesDaVista(vista)` filtrado por `examinavel` (o editor anda só na vista). Botão lupa (`icone('buscar', 'p')`, `class="btn-lupa"`, `data-legenda`, `aria-label="Legenda dos escores"`, 44 px) ao lado do `h2` e do rótulo "Escore ICDAS" no editor. Legenda num lugar próprio (`.icdas-legenda-lugar`), com fundo `[data-fechar-legenda]`, `role="dialog"`, `z-index` acima da folha do editor; os toques da legenda são tratados antes de `[data-fechar]` e não fecham o editor. Em quadrante, dentes maiores (`.icdas.quadrante .icdas-metade` com `max-width` maior e números 15 px).
- [ ] **Step 4:** `npm test` e `npm run e2e` → verdes; captura do Q1, da Boca toda e da legenda aberta.
- [ ] **Step 5:** Commit `feat(app): ICDAS por quadrante e lupa com a legenda dos escores`.

### Task 10: Voltar do celular pergunta antes de sair

**Files:**
- Create: `app/js/voltar.js`, `testes/voltar.test.js`
- Modify: `app/js/app.js`, `app/index.html` (diálogo), `app/css/app.css`, `app/sw.js` (`js/voltar.js`)
- Test: `tools/testar-e2e.js` (passo 5)

**Interfaces:**
- Produces: `instalarGuardaVoltar({ janela, historico, mostrarDialogo, aoSair, visivel, esperar }) → { desligar() }` em `voltar.js`.
  - `janela`: `addEventListener/removeEventListener` (o `window`); ouve `pointerdown` e `keydown` em captura e `popstate`.
  - Guarda = `historico.pushState({ coorteGuarda: true }, '')`, criada no primeiro `pointerdown`/`keydown` e só se não houver guarda nem diálogo aberto.
  - `popstate` com guarda ativa e `e.state?.coorteGuarda` falso → guarda consumida, diálogo aberto: `mostrarDialogo({ ficar, sair })`.
  - `ficar()`: fecha o estado de diálogo e recria a guarda.
  - `sair() → Promise<'saiu' | 'ainda-aqui'>`: `await aoSair()`, `historico.back()`, `await esperar(300)`, `visivel() ? 'ainda-aqui' : 'saiu'`. Continua sem guarda.
  - Padrões: `visivel = () => document.visibilityState === 'visible'`, `esperar = ms => new Promise(r => setTimeout(r, ms))`.

- [ ] **Step 1: Testes que falham** em `testes/voltar.test.js` (janela e histórico falsos):
  - sem toque, nenhum `pushState`; dois `pointerdown` → um `pushState` com `{ coorteGuarda: true }`.
  - `popstate` (estado `null`) depois da guarda → `mostrarDialogo` chamado uma vez; antes de qualquer guarda → não chama.
  - `popstate` com `{ coorteGuarda: true }` não abre diálogo.
  - com o diálogo aberto, `pointerdown` não cria guarda; segundo `popstate` não chama `mostrarDialogo` de novo.
  - `ficar()` → novo `pushState`.
  - `sair()` chama `aoSair` antes de `back`; com `visivel = () => true` devolve `'ainda-aqui'`; com `false`, `'saiu'`; depois de `sair`, `pointerdown` não cria guarda.
- [ ] **Step 2:** `node --test testes/voltar.test.js` → FAIL.
- [ ] **Step 3:** Implementar `voltar.js`. Em `index.html`, depois de `#avisos`:

```html
<div id="dialogo-sair" class="dialogo-fundo" hidden>
  <div class="dialogo" role="alertdialog" aria-modal="true" aria-labelledby="dialogo-sair-titulo" aria-describedby="dialogo-sair-texto">
    <h2 id="dialogo-sair-titulo">Tem certeza que quer sair do app?</h2>
    <p id="dialogo-sair-texto">O que você digitou fica guardado no aparelho.</p>
    <div class="dialogo-botoes"><button type="button" class="btn-sec" id="btn-sair-app">Sair do app</button><button type="button" class="btn-pri" id="btn-ficar">Ficar</button></div>
  </div>
</div>
```
  Em `app.js` (`iniciar`): instalar com `janela: window`, `historico: history`; `aoSair` marca `estado.saindo = true` e roda `estado.antesDeSair` se houver (sem apagá-lo; erro só no console); `beforeunload` só avisa se `estado.pendentes > 0 && !estado.saindo`. `mostrarDialogo`: mostra `#dialogo-sair` com os textos acima e o botão Sair visível; Ficar → esconde, `estado.saindo = false`, `ficar()`; Sair → `sair()` e, se `'ainda-aqui'`, texto `Tudo guardado. Toque em voltar mais uma vez para fechar.` e esconde `#btn-sair-app`. CSS: `.dialogo-fundo` fixo, `inset: 0`, `z-index: 60`, fundo `rgba(15, 23, 32, .45)`, centralizado; `.dialogo` cartão branco, `max-width: 420px`, raio `var(--raio)`; botões ≥ 48 px lado a lado.
- [ ] **Step 4:** e2e (passo 5, com o exame aberto): `pagina.evaluate(() => history.back())` → `#dialogo-sair:not([hidden])`; tocar `#btn-ficar` → diálogo escondido e `#abas` presente; o preenchimento segue igual. `npm test` e `npm run e2e` → verdes.
- [ ] **Step 5:** Commit `feat(app): voltar do celular pergunta antes de sair do app`.

### Task 11: Excluir exame em andamento

**Files:**
- Modify: `app/js/telas/inicio.js`, `app/css/app.css` (se precisar alinhar os dois botões)
- Test: `testes/roteamento.test.js` (junto de `textoConfirmarSaida`); `tools/testar-e2e.js` (novo passo 7b)

**Interfaces:**
- Produces: `textoConfirmarExclusao(codigo) → string` em `inicio.js`.
- Consumes: `descartarRascunho(idExame)` de `app/js/exame.js`.

- [ ] **Step 1: Testes que falham:** `textoConfirmarExclusao('ABCD-2345') === 'Excluir o exame em andamento de ABCD-2345? Tudo o que foi lançado nele será apagado deste aparelho e não poderá ser recuperado.'`; com `''` usa `paciente não escolhido` no lugar do código. No e2e, passo 7b (depois do envio do passo 7): começar um exame novo (paciente não está na lista, nome `Excluir E2E`), voltar pela logo, tocar `[data-excluir]` aceitando o `confirm` (`pagina.once('dialog', d => d.accept())`), conferir aviso `Exame excluído.` e nenhum `[data-continuar]`.
- [ ] **Step 2:** `node --test testes/roteamento.test.js` e `npm run e2e` → FAIL.
- [ ] **Step 3:** Em "Exames em andamento", ao lado de Continuar: `<button type="button" class="btn-sec btn-pequeno btn-perigo" data-excluir="${idExame}">Excluir</button>`; toque → `window.confirm(textoConfirmarExclusao(codigoPaciente))`; confirmado → `descartarRascunho`, `ctx.avisar('Exame excluído.', 'ok')`, redesenhar a tela (`render(container, ctx)`); falha → `ctx.avisar('Não foi possível excluir. Tente de novo.', 'erro')`.
- [ ] **Step 4:** `npm test` e `npm run e2e` → verdes.
- [ ] **Step 5:** Commit `feat(app): excluir exame em andamento na tela inicial`.

### Task 12: Versão 1.4.0, README e conferência final

**Files:**
- Modify: `app/js/config.js`, `app/sw.js`, `README.md`, `docs/superpowers/specs/2026-12-01-quadrantes-e-velocidade-design.md` (meta medida da seção 6)

- [ ] **Step 1:** `1.4.0` em `CONFIG.versao` e `VERSAO`.
- [ ] **Step 2:** README: seção `### 10c. Atualizar para a 1.4.0` depois da 10b: com internet, esperar sumir "aguardando envio" nos aparelhos; `npm install`, `npm run montar`, `clasp push`; **Implantar → Gerenciar implantações → editar → Nova versão → Implantar** (o link `/exec` continua o mesmo); `git add` dos arquivos, `git commit -m "Versão 1.4.0"`, `git push` na `main`; em cada aparelho, **Atualizar** e esperar "Pronto para usar sem internet". Dizer que a ordem servidor/app não importa (nenhuma ação da API mudou) e que o servidor novo é o que deixa a lista e os envios mais rápidos.
- [ ] **Step 3:** Na seção 6 do spec, trocar a meta "no máximo 8 leituras" pelos números medidos nos testes da Task 2 (antes: 10 aberturas e 24 leituras com 1 exame; depois: 2 aberturas, ≤ 11 leituras, sem trava).
- [ ] **Step 4:** `npm test` (todos verdes, mostrar o total), `npm run e2e` (`E2E OK`), `npm run montar` sem erro; `git status` sem arquivos esquecidos (fora `tools/gas-falso.js`).
- [ ] **Step 5:** Commit `chore: versão 1.4.0 e guia de atualização`.
