# Identidade visual da Coorte e organização das telas — Design

Data: 01/12/2026 · Versão do app: 1.3.0 · Complementa `2026-11-28-sistema-coorte-design.md` e `2026-11-29-pdf-e-visualizacao-design.md`. O que este documento não muda continua valendo.

Referências em `ref/`: `padrão de posts.png` (estilo), `logo com nome.png`, `apenas a logo.png`, `ufsm png.png`. Esboços aprovados no navegador: `.superpowers/brainstorm/1442-1796170698/content/` (`inicio.html` opção C, `supra-meio-termo.html` opção 2, `exame-professor.html` cartão "Área do professor").

Marcação: **[P]** = pedido ou escolhido pelo professor; **[C]** = decisão de quem constrói, para o professor conferir.

## 1. Intenção

O app funciona, mas parece genérico e pouco organizado. O professor quer:

- **A identidade visual que a Coorte já usa** nos posts: azul-marinho, azuis claros, formas arredondadas, títulos grandes. **[P]**
- Telas **mais organizadas**. Exemplo: tocar na logo do topo volta à tela inicial. **[P]**
- Uma **tela inicial atraente**. **[P]**
- O **exame simples**, mas agradável. **[P]**
- **Botões mais claros** e **ícones simples, sem cor**, inclusive na área do professor. **[P]**
- **Separação mais visual no supragengival.** **[P]**
- As **logos sem fundo** e com resolução melhor. **[P]**

O app ainda não está instalado em nenhum aparelho e não há dados importantes. **[P]**

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos:** os itens da seção 1, numa única versão, 1.3.0. **[P]**

**Não-objetivos**

- Mudar a navegação do exame: as abas continuam e na mesma ordem. "A navegação está boa." **[P]**
- Mudar o PDF da ficha, a planilha COLETAS, o servidor ou o formato dos dados.
- Funções novas: agendamento, contatos, questionário, gráficos.
- Trocar o link ou a hospedagem.

**Anti-objetivos**

- Mudar as cores dos índices: IPV amarelo `#ffd43b`, ISG e SS vermelho `#e03131`, FRP roxo `#7048e8`. **[P]**
- O exame ficar mais lento de preencher, ou os toques ficarem menores.
- Qualquer coisa que dependa de internet para aparecer (fontes, ícones, imagens).
- Esconder um aviso que protege dados (fila de envio, sessão vencida, conta desativada).

## 3. Restrições

- HTML, CSS e JS sem framework, como hoje. Tudo o que a tela usa entra no cache do `sw.js` (lista `ARQUIVOS`, conferida por `testes/sw.test.js`). Nada de CDN.
- Os testes atuais continuam passando. O teste ponta a ponta (`tools/testar-e2e.js`) pode mudar de seletor onde a tela mudar de estrutura, mas cobre as mesmas coisas.
- Fontes com licença livre (SIL OFL), guardadas em `app/fontes/` com o arquivo de licença.
- Toque mínimo de 44 px em tudo que é clicável.

## 4. Abordagens

| | A favor | Contra |
|---|---|---|
| **1. Tudo de uma vez, na 1.3.0** ✅ | Uma atualização só; o professor testa tudo junto enquanto não há dados | Entrega maior |
| 2. Duas entregas (visual, depois reorganização) | Entregas menores | Duas rodadas de atualização; por um tempo, tela antiga com cores novas |
| Refazer com outro framework | — | Complica o uso sem internet e não traz nada pedido. Descartada |

O professor escolheu a **1**. **[P]**

## 5. Identidade

### 5.1 Cores **[C]** (tiradas do post e das logos)

| Papel | Cor |
|---|---|
| Azul-marinho (topo, faixas, botão principal) | `#1e4f8a` |
| Marinho escuro (texto de destaque, pressionado) | `#163d6d` |
| Fundo da tela | `#ebf3fe` |
| Azul-claro (bordas, faixas de número, enfeites) | `#c7e3ff` / `#dbe8f8` |
| Azul médio (bordas mais firmes) | `#a9bcd4` |
| Texto | `#1b2f4b`; texto suave `#5a6f8c` |
| Sucesso (✓, "Salvo", "Pronto sem internet") | verde atual `#2b9348` / `#1f6b3a` |
| Perigo (Sair, Desativar, Limpar) | vermelho `#c92a2a` |

As cores dos estados dos dentes (presente, ausente, decíduo, não examinável) passam a usar a paleta nova, mantendo o significado: presente neutro com borda azul, ausente cinza riscado, decíduo amarelo-claro, não examinável laranja-claro. **[C]**

### 5.2 Fontes **[C]**

- **Poppins** (400, 500, 600, 700) para todo o texto, como nos posts.
- **Bebas Neue** só para títulos grandes: a saudação da tela inicial e "Área do professor". Não nos títulos do exame.
- Só o subconjunto latino (cobre o português). Arquivos `.woff2`, cerca de 45 KB no total. Se a fonte não carregar, o navegador usa a fonte do sistema.

### 5.3 Logos e ícone do app

- **Topo:** a logo da Coorte em **branco, sem fundo**, feita a partir de `logo com nome.png`: o fundo marinho vira transparente e o texto e o sorriso ficam brancos. Ampliada para a altura usada × 3, com bordas suavizadas. A logo da UFSM fica num **círculo branco**, a partir de `ufsm png.png`, que já não tem fundo. **[C]**
- **Sorriso** (enfeite da tela inicial e ícone do app): redesenhado em SVG (arco e ponto), nítido em qualquer tamanho, a partir de `apenas a logo.png`. **[C]**
- **Login e PDF:** o login usa as mesmas logos do topo. O PDF não muda.
- **Ícone do app e da aba:** sorriso branco sobre quadrado azul-marinho, em 192 e 512 px. `theme_color` do manifesto e do `index.html` passa a `#1e4f8a`. **[C]**
- Se o professor mandar uma exportação maior da logo com nome, basta trocar a imagem de origem e rodar de novo `tools/gerar-logos.js`.

### 5.4 Ícones **[P: simples, sem cor] [C: o desenho]**

Ícones de traço em SVG, de uma cor só (a cor do texto do botão), num arquivo único reaproveitado pelas telas. Não usar emoji: no celular os emojis aparecem coloridos. Conjunto mínimo: novo exame (+), lista/exames, painel/professor, pessoas, paciente (+), baixar, enviar/subir, sair, seta ›, voltar ‹, nuvem com ✓, identificação, dente, buscar, PDF.

### 5.5 Botões **[P: mais claros] [C: os três tipos]**

| Tipo | Aparência | Uso |
|---|---|---|
| Principal | Fundo marinho, texto branco, ícone à esquerda, cantos 14–16 px, sombra leve | Uma ação principal por tela (Novo exame, Enviar, Entrar, Criar usuário) |
| Secundário | Fundo branco, borda azul, texto marinho, ícone | Demais ações |
| Perigo | Fundo branco, texto vermelho | Sair, Desativar, Limpar face |

Linhas de navegação ("cartão-linha"): fundo branco, borda azul-clara, ícone num quadrado azul-claro, título, uma linha de explicação e a seta ›. Usadas na tela inicial e na área do professor.

## 6. Telas

### 6.1 Topo (todas as telas)

- Faixa azul-marinho com a UFSM no círculo branco e a logo da Coorte branca. O indicador Online/Sem internet fica num selo translúcido à direita. **[P/C]**
- **Tocar nas logos leva à tela inicial** quando há conta. No login, não faz nada. Durante um exame, o rascunho já é salvo a cada mudança, então sair pela logo não perde nada; o exame aparece em "Exames em andamento". Enquanto o botão Enviar mostra "Enviando…", a logo não navega, para o aluno ver o resultado do envio. **[P/C]**
- O texto "Coleta de exames bucais" sai do topo e vai para a tela inicial. **[C]**

### 6.2 Tela inicial (esboço C) **[P]**

```
┌──────────────── topo marinho ────────────────┐
│ (UFSM) Coorte                       ● Online │
├──────────────────────────────────────────────┤
│ #vempracoorte · Onda 2026          ◡•        │  faixa marinho, cantos de baixo
│ OLÁ, ANA!                (Bebas)             │  arredondados, enfeite: círculo
│ 12 exames feitos · 4 nesta onda              │  azul e sorriso claro
│ [ ⊕  Novo exame ]  (botão branco)            │
╰──────────────────────────────────────────────╯
 [▤] Meus exames · Ver e baixar a ficha     ›
 [▦] Área do professor · Alunos, pacientes  ›   (só professor)
 Exames em andamento (se houver): linhas com Continuar
 ☁✓ Pronto para usar sem internet
 ⤓ Cópia de segurança      ⇥ Sair
```

- A saudação usa o **primeiro nome**, em maiúsculas. **[C]**
- "Onda" é a onda atual, a mesma que o contador "nesta onda" já usa. Se o aparelho ainda não souber a onda (nunca sincronizou), a linha mostra só "#vempracoorte" e o contador de exames. **[C]**
- A mensagem de conta desativada continua, em destaque, logo abaixo da faixa.

### 6.3 Exame

- **Cartão do paciente** (código, nome, "Salvo no aparelho ✓") no novo estilo.
- **Abas:** mesmas, mesma ordem, agora com ícone e um **✓ verde** quando a etapa não tem pendência. A regra é a mesma lista "Pendências" do Revisar: Identificação ✓ com peso, altura e examinador preenchidos; Supragengival ✓ com ao menos uma marca ou "não realizado"; Subgengival e ICDAS, idem. Dentes e Revisar não levam ✓. **[C]**
- **Questionário:** a aba fica escondida até existir. **[C]**
- **Supragengival (meio-termo 2):** **[P]**
  - cada dente é um cartão branco com borda `#a9bcd4`, cantos 8 px e 3 px de espaço entre os dentes;
  - o número do dente fica numa faixa azul-clara (`#dbe8f8`) no alto do cartão;
  - os três quadros têm fundo branco e borda visível, com a letra do sítio;
  - o título de cada parte vira um selo marinho ("Superior · vestibular");
  - os botões IPV, ISG e FRP e o rodapé com os percentuais seguem como estão, no estilo novo;
  - marcar e ver continuam iguais.
- **Subgengival, ICDAS, Dentes e Revisar:** mesma estrutura, com as cores, fontes e botões novos. O teclado do periograma mantém o tamanho das teclas.

### 6.4 Área do professor (painel) **[P]**

- Faixa marinho com "ÁREA DO PROFESSOR" em Bebas e três números: **exames** (de `listarExames`), **alunos** ativos (de `listarUsuarios`) e **pacientes** (da lista de pacientes já guardada no aparelho pela sincronização). Número que não carregar mostra "—". **[C]**
- Quatro cartões-linha, cada um abrindo a **própria tela**:
  1. **Exames:** a tela atual `professor-exames`.
  2. **Alunos e professores:** lista, criar usuário, novo código, desativar. É o conteúdo atual da seção "Usuários".
  3. **Pacientes:** cadastrar paciente, com o formulário atual.
  4. **Importar cópia de segurança:** o conteúdo atual.
- Cada tela interna tem no alto "‹ Área do professor" para voltar. As funções, permissões e chamadas ao servidor não mudam; só a organização.
- Sem internet ou sessão vencida: as mesmas mensagens de hoje, no estilo novo.

### 6.5 Demais telas

- **Login:** faixa marinho com as logos maiores, cartão branco com as abas Entrar / Primeiro acesso e o botão principal.
- **Escolher paciente, Meus exames e Ficha:** estilo novo, com ícones nos botões (buscar, PDF, voltar). Mesma estrutura.
- **Avisos no topo** (fila, sessão, nova versão, iPhone): estilo novo, mesmo conteúdo.
- **Aviso "este navegador pode apagar dados":** deixa de ser uma faixa laranja fixa. Vira um aviso menor, azul-claro com ícone, que o aluno pode fechar. Fechado, some até o app ser aberto de novo (guardado em `sessionStorage`); volta enquanto o problema existir. **[C]**

## 7. Implantação

- Versão `1.3.0` em `config.js` e `sw.js`; fontes, logos novas e ícones em `ARQUIVOS`.
- Só o site muda. O servidor do Google não precisa de nova implantação.
- Publicar pela `main`, como nas versões anteriores, depois da conferência do professor.

## 8. Testes

- Os testes atuais continuam passando.
- **Novos testes:**
  - regra do ✓ das abas (função pura sobre o exame);
  - o toque na logo navega para "inicio" com conta e não faz nada sem conta;
  - `ARQUIVOS` inclui fontes e logos;
  - as logos novas têm cantos transparentes, a resolução e o peso esperados;
  - o manifesto usa os ícones e a cor novos.
- **Ponta a ponta:** ajustar ao painel do professor (entrar em "Exames" pelo cartão) e conferir que a logo leva ao início.
- **Conferência visual:** capturas de login, início, cada aba do exame, painel e telas internas do professor, Meus exames e Ficha, em 390×844, 768×1024 e 1024×768. Verificar rolagem lateral, textos cortados e contraste (texto normal ≥ 4,5:1).

## 9. Ficou com o construtor

Tamanhos exatos, espaçamentos, sombras, desenho fino dos ícones, formas do enfeite da faixa, textos de ajuda e a ordem interna do CSS.
