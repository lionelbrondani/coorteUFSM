# Quadrantes, SS no cursor, voltar, excluir rascunho, lupa do ICDAS e velocidade (versão 1.4.0)

Data: 2026-12-01. Pedido do professor depois de usar a 1.3.0 em campo.

## Intenção

O exame é ditado: o examinador fala o quadrante que vai seguir e o anotador lança no app. Hoje as telas mostram a arcada
inteira (Superior/Inferior), as casas ficam pequenas e o anotador se perde. Além disso, o app está lento para carregar os
pacientes e "tudo mais", o botão voltar do celular fecha o app sem perguntar, não dá para apagar um exame começado por
engano e, no ICDAS, falta um jeito rápido de relembrar os escores.

## Objetivos

1. **Quadrantes em tudo**: Supragengival, Subgengival e ICDAS mostram um quadrante por vez, escolhido em botões Q1 a Q4,
   e um quinto botão, **Boca toda**, que mostra a tela de hoje. No Subgengival, o teclado percorre o quadrante escolhido:
   vestibular dos dentes do quadrante, depois palatina/lingual.
2. **SS como passo do cursor**: depois do NIC, o cursor vai para a casa SS do mesmo sítio. SS marca e segue para o PS do
   próximo sítio; um número digitado ali significa "sem sangramento" e já entra no PS do próximo sítio.
3. **Voltar do celular pergunta antes de sair**: "Tem certeza que quer sair do app?" com Ficar e Sair.
4. **Excluir exame em andamento** na tela inicial, com confirmação.
5. **Lupa no ICDAS** que abre a legenda dos escores (0 a 6), da atividade e das restaurações.
6. **App mais rápido**: menos trabalho por pedido no servidor e menos idas ao servidor no app.

## Não objetivos

- Nenhuma mudança nos dados: rascunho, fila, colunas da COLETAS, ficha HTML e PDF continuam iguais. Cada sítio e cada face
  já são gravados pela chave própria; quadrante é só um jeito de mostrar e de ordenar o cursor.
- A aba Dentes não muda (já é por quadrante).
- Não trocar o Apps Script/Sheets por outro servidor.

## Anti-objetivos (falhou mesmo que funcione)

- Digitar no quadrante errado sem perceber (por isso o cursor para no fim do quadrante, em vez de pular sozinho).
- Perder o que foi digitado ao tocar em voltar, ao excluir ou ao trocar de quadrante.
- A otimização deixar passar sessão vencida ou conta desativada, ou duplicar exame.
- Apagar um exame em andamento com um toque só.

## Restrições

- O app funciona sem internet; nada do que muda aqui pode depender de rede, exceto a sincronização.
- `app/js/esquema.js` é copiado para o Apps Script: só `export const` / `export function` no topo, sem imports e sem DOM.
- No Apps Script, nenhum código de nível superior lê valores de outro arquivo (ordem de carga não garantida).
- Versão nova (`1.4.0`) nos dois lugares: `CONFIG.versao` em `app/js/config.js` e `VERSAO` em `app/sw.js`; arquivo novo
  em `app/` entra em `ARQUIVOS` do `sw.js` (o `testes/sw.test.js` confere).
- Chrome no Android ignora no botão voltar as entradas de histórico criadas sem toque do usuário; a "guarda" do voltar
  precisa ser criada dentro de um toque.
- Não existe jeito de um site instalado (PWA) se fechar sozinho: no app instalado, quem fecha é o voltar do sistema.
- `tools/gas-falso.js` tem uma mudança local que não é deste trabalho (`deleteRows`); não mexer nem incluir nos commits.

## Abordagens consideradas

### Quadrantes

| | Como | Troca |
|---|---|---|
| **A (escolhida)** | Botões Q1–Q4 dentro de cada aba; cada aba lembra o seu quadrante; no Subgengival o teclado anda só no quadrante | Um toque a mais ao trocar de aba; em troca, cada aba fica onde o anotador deixou |
| B | Um seletor único acima das abas, valendo para todas | O exame é feito por tipo (Supra inteiro, depois Sub...), então ao trocar de aba quase sempre estaria no quadrante errado |
| C | Boca inteira na tela, só destacando o quadrante | Não deixa mais explícito; casas continuam pequenas |

### Velocidade

| | Como | Troca |
|---|---|---|
| **A (escolhida)** | Cortar trabalho repetido no Apps Script + menos idas ao servidor no app | Mantém custo zero e a planilha; exige `clasp push` e nova versão da implantação |
| B | Outro servidor (Firebase, Supabase...) | Muito mais rápido, mas é migração inteira, contas novas e quebra o modelo planilha |
| C | Guardar a lista de pacientes no CacheService | Complica (dados velhos); a opção A já tira a maior parte da espera |

O professor deixou o "como" comigo; as duas escolhas são minhas.

## Desenho

### 1. Quadrantes

**Definição (em `esquema.js`, compartilhado):**

```
QUADRANTES = [
  { q: 1, dentes: [17, 16, 15, 14, 13, 12, 11] },
  { q: 2, dentes: [21, 22, 23, 24, 25, 26, 27] },
  { q: 3, dentes: [31, 32, 33, 34, 35, 36, 37] },
  { q: 4, dentes: [47, 46, 45, 44, 43, 42, 41] },
]
sequenciaQuadrante(dentes, q)  // sítios do quadrante: vestibular de cada dente examinável, depois a face interna
```

A ordem dos dentes e dos sítios é a da ficha (a mesma de hoje, da esquerda para a direita na tela): Q1 17→11, Q2 21→27,
Q3 31→37, Q4 47→41; dentro do dente, `sitiosDaFace` (D-face-M nos quadrantes 1 e 4; M-face-D nos 2 e 3). A palatina/lingual
segue a mesma direção da vestibular. `sequenciaPeriograma` continua existindo (outros usos), sem mudança.

**Seletor (igual nas três abas):** faixa fixa no topo da aba, com cinco botões grandes:

```
[  Q1  ] [  Q2  ] [  Q3  ] [  Q4  ] [ Boca toda ]
 17–11    21–27    31–37    47–41
```

O escolhido fica cheio (marinho). Os títulos das faixas passam a dizer o quadrante: "Quadrante 1 · vestibular",
"Quadrante 1 · palatina", "Quadrante 4 · lingual". Em **Boca toda**, cada aba mostra exatamente a tela de hoje (arcadas
superior e inferior, com os títulos de hoje). Funciona igual no modo somente leitura (só navega). Em telas estreitas, os
cinco botões cabem numa linha (rótulo da faixa de dentes menor ou escondido, se precisar).

**Memória da escolha:** por exame e por aba, enquanto o app estiver aberto (como o cursor do Subgengival já faz hoje,
num `Map` do módulo). Não vai para o rascunho. Ao abrir a aba pela primeira vez no exame:
- Subgengival: o primeiro quadrante (na ordem 1→4) com algum sítio examinável sem PS; se todos completos, Q1.
- Supragengival e ICDAS: Q1.

**Supragengival:** os botões Q1–Q4 e Boca toda substituem Superior/Inferior. Num quadrante, a tela mostra as duas
faixas do quadrante (vestibular e palatina/lingual), 7 dentes, em qualquer largura de tela; quadrados maiores que hoje.
Em Boca toda, as quatro faixas de hoje, uma embaixo da outra em telas estreitas (rolando). Índices IPV/ISG/FRP e o rodapé
com as porcentagens (boca toda) não mudam.

**Subgengival:**
- A tela mostra as duas faixas do quadrante (vestibular e palatina/lingual), 21 casas por linha.
- O teclado percorre `sequenciaQuadrante(exame.dentes, q)`.
- Cursor lembrado por exame **e** por quadrante (chave `idExame:q`); ao voltar a um quadrante, o cursor está onde ficou.
- Título: `Q2 · dente 23 · Vestibular · sítio 4 de 42 · NIC`.
- **Fim do quadrante**: o cursor para; título `Quadrante 2 completo ✓ · escolha o próximo quadrante`; números não fazem
  nada até escolher outro quadrante (ou tocar numa casa).
- Botão do quadrante ganha ✓ quando todos os sítios examináveis do quadrante têm PS e NIC (SS vazio é "sem sangramento").
  Quadrante sem dentes examináveis mostra "Nenhum dente examinável neste quadrante" e conta como completo.
- **Boca toda** no Subgengival: a tela e a ordem do teclado de hoje (`sequenciaPeriograma`: superior vestibular 17→27,
  superior palatina, inferior vestibular 47→37, inferior lingual), já com o passo SS da seção 2. Cursor próprio (chave
  `idExame:todos`); no fim, `Subgengival completo ✓`, como hoje. O botão Boca toda ganha ✓ quando os quatro quadrantes
  estão completos.
- O ✓ da aba Subgengival (abasConcluidas) não muda.
- Supragengival e ICDAS não têm ✓ por quadrante: quadrado vazio é "sem placa/sangramento" e face vazia não é pendência,
  então não há como saber se o quadrante terminou.

**ICDAS:** num quadrante, a tela mostra os 7 dentes do quadrante, maiores. No editor da face, "‹ Dente anterior" e
"Próximo dente ›" andam só dentro do quadrante (desativados nas pontas). Em Boca toda, as duas arcadas de hoje, e o editor
anda pela boca toda, como hoje. Rodapé (lesões e restauradas, boca toda) não muda.

### 2. SS como passo do cursor (`periograma.js`)

O estado passa a ser `{ indice, campo: 'ps' | 'nic' | 'ss' }`; o campo auxiliar `ultimo` deixa de existir.

| Onde está o cursor | Número digitado | Tecla SS | ⌫ Voltar |
|---|---|---|---|
| PS do sítio i | grava PS(i) → NIC(i) | alterna SS(i), cursor fica | → SS(i−1) (no 1º sítio, não muda) |
| NIC do sítio i | grava NIC(i) → **SS(i)** | alterna SS(i), cursor fica | → PS(i) |
| **SS do sítio i** | sem sangramento: vai ao sítio i+1, grava PS(i+1) → NIC(i+1). No último sítio: vai ao fim, nada gravado | alterna SS(i) e vai ao PS(i+1) (ou ao fim) | → NIC(i) |
| Fim do quadrante | nada | nada | → SS(último) |

- O cursor amarelo aparece na casa SS quando `campo === 'ss'`.
- A etiqueta pequena do botão SS mostra o sítio do cursor (`23 V M`); no fim, vazia.
- Tocar numa casa PS ou NIC leva o cursor até ela (como hoje). Tocar numa casa SS alterna o sangramento daquele sítio sem
  mover o cursor; se for exatamente a casa SS onde o cursor está, faz o mesmo que a tecla SS (marca e segue).
- `criarEstadoPerio` continua: primeiro sítio sem PS; tudo preenchido → fim.
- Nada é apagado por Voltar (como hoje).

### 3. Botão voltar do celular (módulo novo `app/js/voltar.js`, ligado em `app.js`)

- No primeiro toque do usuário na página (pointerdown/keydown em captura), o app cria uma entrada "guarda" no histórico
  (`history.pushState({ coorteGuarda: true }, '')`).
- Voltar do celular tira a guarda → evento `popstate` → abre um diálogo do próprio app (não `window.confirm`):

```
┌───────────────────────────────────────┐
│  Tem certeza que quer sair do app?     │
│  O que você digitou fica guardado      │
│  no aparelho.                          │
│        [ Ficar ]   [ Sair do app ]     │
└───────────────────────────────────────┘
```

- **Ficar**: fecha o diálogo e recria a guarda (dentro do toque, então o Chrome respeita). Nada muda na tela.
- **Sair do app**: grava o que estiver pendente (o mesmo `antesDeSair` que a logo usa), desliga o aviso de `beforeunload`
  e chama `history.back()`. Num navegador comum isso sai do site. No app instalado não há como fechar sozinho: se a página
  continuar visível depois de ~300 ms, o diálogo troca o texto para "Tudo guardado. Toque em voltar mais uma vez para
  fechar." e mostra só o Ficar.
- Com o diálogo aberto (guarda já consumida), um segundo voltar do celular fecha o app — o padrão "voltar duas vezes para
  sair". O exame já grava sozinho ao ocultar a página (`pagehide`/`visibilitychange`), então nada se perde.
- O aviso de `beforeunload` (exames aguardando envio) continua para fechar a aba no computador.
- Lógica testável sem navegador: `instalarGuardaVoltar({ janela, historico, mostrarDialogo, aoSair })`.

### 4. Excluir exame em andamento (tela inicial)

- Cada linha de "Exames em andamento" ganha, ao lado de "Continuar", um botão "Excluir" (estilo perigo, pequeno).
- Confirmação: `Excluir o exame em andamento de {código}? Tudo o que foi lançado nele será apagado deste aparelho e não
  poderá ser recuperado.` (um `window.confirm`, como o resto do app faz).
- Confirmado: `descartarRascunho(idExame)`, aviso "Exame excluído." e a tela inicial é redesenhada.
- Só rascunhos (nunca exames na fila ou enviados).

### 5. Lupa no ICDAS

- Ícone de lupa (o `buscar` que já existe) em dois lugares: ao lado do título "ICDAS e restaurações" e ao lado do rótulo
  "Escore ICDAS" no editor da face.
- Abre uma folha/diálogo com a legenda, a partir das listas de `config.js` (`ICDAS`, `ATIVIDADE`, `RESTAURACOES`): o número
  ou código, a cor usada no desenho e a descrição. Fecha no ✕ ou tocando fora. Só leitura (não escolhe escore).
- Abrir a legenda com o editor aberto não fecha o editor.

### 6. Velocidade

Medido no servidor simulado, por pedido (`sincronizar` do aluno): 10 aberturas de planilha (`openById`), 13 leituras,
1 gravação da sessão + `flush` e a trava global (um aparelho espera o outro). `listarExames` do professor: 9 aberturas e
13 leituras. Cada abertura e cada leitura é uma ida aos servidores do Google.

**Servidor (Apps Script):**
1. **Planilha aberta uma vez por pedido**: `planilhaSistema_()` e `planilhaColetas_()` guardam o objeto numa variável do
   arquivo; `doPost` zera essa variável no começo de cada pedido (no Apps Script cada execução já começa limpa; a zeragem
   é para o servidor simulado dos testes, que reaproveita o contexto).
2. **Sessão sem trava na maioria dos pedidos**: `usuarioDoToken_` lê Sessoes e Usuarios sem trava; só regrava
   `ultimoUso`/`expiraEm` quando a última regravação tem mais de 1 hora — e só aí usa a trava e o `flush`. Validade da
   sessão continua 30 dias corridos desde o último uso (diferença máxima de 1 hora). Dentro da trava, a linha da sessão é
   procurada de novo pelo `tokenHash` antes de gravar (o número da linha pode ter mudado). Sessão vencida, ausente ou conta
   desativada continuam dando `SESSAO`/`DESATIVADO` exatamente como hoje.
3. **Colunas vizinhas numa leitura só**: `lerColunas_` junta as colunas pedidas em blocos contíguos (deixando passar
   buracos pequenos, até 10 colunas) e faz uma leitura por bloco, em vez de uma por coluna. Mesma saída de hoje.
4. **Log mantido** (auditoria de quem baixou a lista identificada e quem abriu exames): continua uma linha por pedido.
   Decisão minha: cortar o Log economizaria pouco perto dos itens 1 a 3 e perderia rastreabilidade.

5. **Tabela numa leitura só**: `lerTabela_` lê cabeçalho e dados de uma vez (antes, duas leituras por tabela).

Medido no servidor simulado, com 1 exame na COLETAS e pedido dentro da hora (testes em
`testes/servidor-velocidade.test.js`):

| Pedido | Antes (aberturas / leituras / trava) | Depois |
|---|---|---|
| `sincronizar` | 10 / 24 / sim | 2 / 9 / não |
| `obterExame` | 8 / 14 / sim | 2 / 8 / não |
| `listarExames` | 9 / 13 ou mais / sim | 2 / 10 / não |

Fora a linha do Log, nenhuma gravação. O ganho real em segundos só é conferido depois de implantar.

**App:**
5. **"Ver ficha" usa primeiro a cópia do aparelho**: em `carregarExame`, se existe a cópia guardada do exame
   (`exameGuardado`), ela abre na hora; o servidor só é esperado quando não há cópia (ex.: professor abrindo exame de
   outro aluno). Hoje o servidor é sempre chamado primeiro para exames já enviados. *Decisão da revisão final:* com
   cópia, o servidor ainda é consultado em segundo plano (`atualizacao`), regrava a cópia e passa a valer para o PDF; a
   ficha só é redesenhada se o que aparece mudou. Assim uma correção feita à mão na COLETAS continua chegando ao aluno.
6. **Lista de pacientes atualizada ao abrir "Novo exame"**: se há internet e a última sincronização (`servidorEm`) tem
   mais de 2 minutos, a tela pede uma sincronização em segundo plano, mostra "Atualizando a lista…" e, quando termina e a
   tela ainda está aberta, redesenha a lista mantendo o que foi digitado na busca. A lista guardada aparece na hora,
   como hoje; nada espera a rede.

### 7. Versão e implantação

- Versão `1.4.0` em `config.js` e `sw.js`; `js/voltar.js` (e qualquer outro arquivo novo) em `ARQUIVOS`.
- README: seção "Atualizar para a 1.4.0": `npm run montar`, `clasp push`, nova versão da implantação (o link `/exec`
  continua o mesmo) e `git push` do app. App novo com servidor velho e servidor novo com app velho funcionam (nenhuma ação
  da API muda), então a ordem não importa.

## Testes esperados

- `periograma`: o passo SS (todas as linhas da tabela da seção 2), último sítio, Voltar passando pela SS.
- `esquema`: `QUADRANTES` e `sequenciaQuadrante` (ordem, faces, dentes ausentes/não examináveis pulados).
- Quadrante inicial do Subgengival e ✓ de quadrante completo e de Boca toda (lógica pura, sem DOM).
- Boca toda no Subgengival percorre `sequenciaPeriograma` (a ordem de hoje).
- `voltar.js`: guarda criada só depois de toque; popstate abre o diálogo; Ficar recria a guarda; Sair grava antes e chama
  `back`; fallback do app instalado.
- Servidor simulado: contagem de aberturas/leituras/trava por pedido (meta da seção 6); sessão regravada só depois de
  1 hora; sessão vencida e conta desativada continuam recusadas; `lerColunas_` igual ao de antes.
- `exames-locais`: `carregarExame` com cópia local não espera o servidor (e o consulta em segundo plano); sem cópia,
  chama.
- Os 269 testes atuais continuam passando; `npm run e2e` continua verde.

## Fica para quem constrói

- Tamanho exato dos botões e das casas por quadrante (seguir o estilo 1.3.0 de `app.css`).
- Onde exatamente prender a faixa dos quadrantes no topo de cada aba (junto do `sub-fixo`/`supra-fixo` que já existem).
- Texto final dos avisos, mantendo o tom do app.

## Decisões minhas (para o professor conferir)

1. Boca toda (pedido do professor) é a tela de hoje; no Subgengival, o teclado segue a ordem de hoje, por arcada. Ao
   abrir a aba, a escolha inicial é um quadrante (Subgengival: o primeiro incompleto; Supra e ICDAS: Q1), não a Boca toda.
2. No fim do quadrante, o cursor do Subgengival para e pede o próximo (não pula sozinho).
3. Ordem dentro do quadrante igual à da ficha, a mesma de hoje: Q1 17→11, Q2 21→27, Q3 31→37, Q4 47→41; vestibular
   primeiro, depois palatina/lingual na mesma direção.
4. No app instalado, "Sair do app" grava tudo e pede um segundo toque no voltar (não há como o site se fechar sozinho).
5. Log de auditoria mantido.
6. Lupa só mostra a legenda; não escolhe escore.
