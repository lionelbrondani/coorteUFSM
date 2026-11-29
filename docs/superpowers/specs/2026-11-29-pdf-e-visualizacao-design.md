# PDF da ficha, visualização de exames e periograma empilhado — Design

Data: 29/11/2026 · Complementa `2026-11-28-sistema-coorte-design.md` (o que este documento não muda continua valendo). Referência da ficha: o PDF de `ref/`.

Marcação: **[P]** = pedido ou escolhido pelo professor; **[C]** = decisão de quem constrói, para o professor conferir.

## 1. Intenção

O professor testou a primeira versão e não gostou de quatro pontos:

1. Ao fim do exame, quer um PDF **igual à ficha em papel**, preenchido eletronicamente, salvo e enviado ao banco com a coleta. **[P]**
2. No subgengival, `3|5` lado a lado confunde. A equipe está acostumada a ler os números **um embaixo do outro**, como na ficha. **[P]**
3. Quer **ver os exames depois de feitos**. Hoje o servidor devolve só 4 índices e o aparelho apaga o exame depois do envio. **[P]**
4. Pode ser um **webapp comum**, desde que continue funcionando sem internet. **[P]**

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos:** os quatro pontos acima, inclusive para exames enviados antes desta versão.

**Não-objetivos**

- Troca de hospedagem ou de link. Adiada pelo professor. **[P]** O que o incomoda é o nome dele no link; a opção mais simples é uma organização no GitHub.
- Edição de exames enviados, painel com gráficos, agendamentos e questionário.
- Enviar o PDF por e-mail ou entregar ao paciente.

**Anti-objetivos**

- Um problema no PDF atrasar, bloquear ou apagar uma coleta.
- Nome de paciente em COLETAS, no nome do arquivo ou no log.
- O PDF discordar da planilha.
- O preenchimento ficar mais lento que hoje.

## 3. Restrições

- Custo zero, HTML/CSS/JS sem framework, servidor Apps Script, conta Gmail do projeto.
- Tudo o que o aparelho usa precisa estar no cache do `sw.js`, sem CDN.
- App antigo com servidor novo, e app novo com servidor antigo, precisam continuar enviando exames.

## 4. Abordagens

**PDF**

| | Igual à ficha | Sem internet | Desvantagem |
|---|---|---|---|
| **A. Escrever em cima do PDF original, no aparelho** ✅ | Sim | Sim | Cerca de 1,5 MB a mais no app |
| B. Montar no Google (Docs) | Não | Não | Lento, tabelas mudam |
| C. Imprimir a tela | Parecido | Sim | Salvar à mão em cada exame |

**Ver exame enviado**

| | Desvantagem |
|---|---|
| **A. Buscar no servidor e guardar cópia no aparelho** ✅ | Novas ações no servidor |
| B. Abrir só o PDF do Drive | Exige internet e acesso ao Drive; não cobre exames antigos |

O professor escolheu **A nos dois**. **[P]**

## 5. PDF

### 5.1 Geração

- `app/ficha/ficha-2026.pdf` é cópia do PDF original, usada como fundo. Está em branco e não tem dados pessoais, mas fica pública junto com o app. Biblioteca `pdf-lib`, guardada em `app/lib/` e carregada só quando necessária.
- Módulo `app/js/ficha-pdf.js`: função pura `gerarFichaPdf(exame, { nome, modelo }) → Uint8Array`, testável no Node.
- As posições são constantes medidas no PDF original: as 43 linhas verticais e as 19 horizontais das tabelas das páginas 1 e 2 (as colunas **não** têm largura igual) e as caixas dos dentes da página 3.
- O mesmo exame sempre gera o mesmo conteúdo.
- O título impresso diz "2026". Numa onda nova, o professor fornece o PDF novo; até lá, vale o modelo mais recente. **[C]**

### 5.2 Preenchimento **[C]** (o professor não descreveu a convenção do papel)

| Campo | O que aparece |
|---|---|
| Nome, data, examinador, anotador, peso, altura | Sobre as linhas; data em DD/MM/AAAA; `X` no aparelho ortodôntico |
| IPV, ISG, FRP, SS | `1` ou `0` em todo sítio de dente examinável, igual a COLETAS |
| PS, NIC | O número; vazio se não foi medido |
| Dente ausente | Traço horizontal atravessando as casas do dente; na página 3, `X` na caixa |
| Dente não examinável | Como o ausente, mas tracejado |
| Dente decíduo | `d` pequeno ao lado do número |
| Seção não realizada | Tabela vazia com "Não realizado: motivo" |
| ICDAS e restaurações | Código na face (ex.: `3a`, `RC/5i`), com a regra da tela; face sem código fica vazia |
| Rodapé | Código do paciente e do exame, pequeno e cinza |

Texto longo diminui até caber. Caractere que a fonte não tem vira `?`, nunca erro.

### 5.3 Envio e armazenamento

```
Enviar ─▶ fila ─▶ servidor grava em COLETAS ─▶ confirma ─▶ sai da fila
                                                  │
            sincronizar devolve temPdf por exame ◀┘
            sem PDF? gera ─▶ salvarFichaPdf ─▶ Drive + aba Fichas
```

- **O exame nunca espera pelo PDF.** A fila de exames não muda.
- Quem diz o que falta é o servidor. `sincronizar` passa a devolver `temPdf` em cada exame do aluno. Para os que não têm, o aparelho obtém o exame (cópia local ou servidor), gera e envia, no máximo 3 por ciclo. Falha de rede tenta de novo no próximo ciclo. Assim os exames antigos também ganham PDF. **[C]**
- Se o servidor não devolver `temPdf` (versão antiga), o app não tenta.
- Ação `salvarFichaPdf { idExame, pdfBase64 }`: só o autor ou o professor; confere a assinatura `%PDF` e o limite de 5 MB; idempotente por `idExame`, dentro da trava.
- Arquivo na pasta privada "Coorte · Fichas PDF", com subpasta por onda. Nome: `AAAA-MM-DD_CODIGO_idExame.pdf`, sem o nome do paciente.
- Nova aba `Fichas` na planilha SISTEMA: `idExame, codigoPaciente, onda, idArquivo, link, idUsuario, recebidoEm`. O link não vai para COLETAS porque o PDF identifica o paciente. Como a SISTEMA já existe, a aba é criada se faltar.
- O PDF do Drive é o registro do momento do envio e não é refeito. O botão "Baixar PDF" gera na hora com os dados atuais; se a planilha for corrigida à mão, os dois podem diferir. **[C]**
- O PDF não é salvo sozinho no aparelho, por privacidade. Só o botão baixa. **[C]**

## 6. Ver exames

- `exameDeLinha(linha)` em `tabulacao.js` (módulo compartilhado) reconstrói o exame a partir da linha de COLETAS (valores inválidos viram vazio), desfazendo `linhaColetas`. COLETAS é a fonte, então uma correção feita nela aparece na tela. Vale para exames já enviados.
- Ação `obterExame { idExame }`: aluno só os próprios (senão `NEGADO`), professor qualquer um. Registra "abrir exame" no Log. Devolve o exame, o nome do paciente e `temPdf`.
- Ação `listarExames`, só professor: todos os exames com `atual = 1` (data, código, nome do paciente, aluno, onda, índices, `temPdf`).
- Cópia local: ao sair da fila, o exame é guardado no IndexedDB por conta (`cache`, chave `exame:<email>:<idExame>`). A remoção da fila não depende dessa cópia dar certo. Os próprios exames abertos do servidor também são guardados. Exames que o professor abre **não** ficam no aparelho. **[C]** Desativar a conta apaga essas cópias junto com o cache.
- Com internet, vale o servidor; sem internet, a cópia local. Sem nenhum dos dois: "Este exame precisa de internet para abrir."

**Tela "Ficha"** (`telas/ficha.js`, somente leitura): página única na ordem do papel, com cabeçalho, supragengival em linhas IPV/ISG/FRP (cores da tela), subgengival em linhas PS/SS/NIC, odontograma ICDAS e índices. Botões "Baixar PDF" e "Voltar". Abre a partir de:

- **Meus exames:** qualquer item, enviado ou aguardando.
- **Área do professor → Exames:** lista com busca por nome ou código e filtros de onda e aluno.

## 7. Periograma empilhado

```
Superior vestibular
          17           16           15
       D  V  M      D  V  M      D  V  M
 PS    3  2  3      2  2 [_]     .  .  .    [_] = cursor
 SS    ■            ■
 NIC   3  2  4      2  2  .      .  .  .
```

- Linhas PS, SS, NIC, na ordem da ficha, com as letras dos sítios.
- A partir de 1000 px de largura, 17→27 numa linha só. Abaixo disso, duas metades, como hoje. **[C]**
- Sequência de digitação, teclado, 5+, SS e Voltar não mudam.
- Tocar em PS leva o cursor ao PS; em NIC, ao NIC; em SS, marca ou desmarca sem mover o cursor. **[C]**
- SS marcado = casa vermelha na linha SS; os números ficam sempre legíveis. **[C]**
- A tela supragengival não muda: nela cada casa é tocada, e 42 colunas ficariam estreitas demais. **[C]**

## 8. Webapp sem internet

- O service worker já faz o site abrir offline sem instalar, depois de uma visita com internet. Isso fica.
- Instalar passa a ser opcional nos textos e no README. No iPhone/iPad o aviso continua, porque o Safari pode apagar os dados após 7 dias sem uso do site.
- O exame e a ficha usam a largura do computador ou tablet.
- Novo indicador "Pronto para usar sem internet ✓" no início, quando todos os arquivos estão guardados. **[C]**

## 9. Logos

- Logo do app = **logo da Coorte de Adolescentes do cabeçalho do PDF**, mais a **logo da UFSM**. **[P]**
- Cabeçalho do app em fundo branco, com as duas logos lado a lado; login com as duas em tamanho maior. **[C]**
- Ícone do app e da aba: a logo da Coorte sobre fundo branco. **[C]**
- A logo da Coorte no PDF tem só 276×239 px (o desenho ocupa 185×92). No cabeçalho fica boa; no ícone de 512 px fica um pouco suave. Se o professor mandar o arquivo original, basta trocar a imagem.
- A logo da UFSM vem de `ref/Ficha PED/assets/logo-ufsm.png` (alta resolução), reduzida.

## 10. Implantação

- Versão `1.1.0` em `config.js` e `sw.js`.
- O `DriveApp` pede uma permissão nova. **Antes** de publicar a nova versão do servidor, o professor executa `autorizarDrive` uma vez no editor; sem isso o servidor pode recusar todos os pedidos. Entra no README como passo obrigatório e na ordem certa.
- Ordem: autorizar → publicar o servidor → publicar o app.

## 11. Testes

- `exameDeLinha(linhaColetas(e))` devolve os mesmos dados clínicos dos dentes examináveis, com ausentes, decíduos, não examináveis e seções não realizadas.
- PDF: 3 páginas, texto esperado na célula certa (posição conferida por extração de texto), nome com acentos e caractere fora da fonte. Conferência visual de uma ficha cheia, uma com ausentes e uma com seção não realizada.
- Servidor: permissões de `obterExame`, `listarExames` e `salvarFichaPdf`; idempotência; aba `Fichas` criada em planilha já existente.
- Fila: falha do PDF ou da cópia local não retém o exame nem o duplica; compatibilidade com servidor sem `temPdf`.
- Ponta a ponta: exame offline, volta a internet, linha em COLETAS, PDF no Drive falso, exame aberto online e offline.
- Capturas do periograma em 1024×768, 768×1024 e 390×844.

## 12. Ficou com o construtor

Tamanhos de fonte e ajustes finos no PDF, redução do tamanho do modelo sem mudar a aparência, estilo da tela Ficha e textos de ajuda.
