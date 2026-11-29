/* Acesso às duas planilhas: SISTEMA (identificada) e COLETAS (pesquisa, sem identificação). */

const CABECALHOS = {
  Usuarios: ['idUsuario', 'nome', 'email', 'perfil', 'ativo', 'desativadoEm', 'hash', 'sal', 'codigoHash', 'codigoExpira', 'criadoEm'],
  Pacientes: ['codigo', 'nome', 'nascimento', 'sexo', 'whatsapp', 'responsavel', 'telefoneResponsavel', 'escola', 'turma',
    'endereco', 'observacoes', 'ativo', 'situacao', 'criadoPor', 'criadoEm'],
  Agendamentos: ['idAgendamento', 'codigoPaciente', 'idUsuario', 'dataHora', 'local', 'observacao', 'situacao', 'idExame', 'criadoPor', 'criadoEm'],
  Ondas: ['onda', 'inicio', 'fim', 'ativa'],
  Questionario: ['idPergunta', 'ordem', 'secao', 'texto', 'tipo', 'opcoes', 'obrigatoria', 'ativa'],
  Sessoes: ['tokenHash', 'idUsuario', 'criadoEm', 'ultimoUso', 'expiraEm'],
  Log: ['quando', 'idUsuario', 'acao', 'alvo', 'detalhe'],
  Recebidos: ['recebidoEm', 'idEnvio', 'idUsuario', 'json', 'resultado'],
  Fichas: ['idExame', 'codigoPaciente', 'onda', 'idArquivo', 'link', 'idUsuario', 'recebidoEm'],
};

const ABA_COLETAS = 'Coletas';

function planilhaSistema_() {
  return abrirOuCriar_('SISTEMA_ID', 'Coorte · Sistema', function (ss) {
    const nomes = Object.keys(CABECALHOS);
    nomes.forEach(function (nome, i) {
      const sh = i === 0 ? ss.getSheets()[0].setName(nome) : ss.insertSheet(nome);
      prepararAba_(sh, CABECALHOS[nome]);
    });
    const ano = new Date().getFullYear();
    acrescentarObjeto_(ss.getSheetByName('Ondas'), { onda: ano, inicio: ano + '-01-01', fim: ano + '-12-31', ativa: 1 });
  });
}

function planilhaColetas_() {
  return abrirOuCriar_('COLETAS_ID', 'Coorte · Coletas', function (ss) {
    prepararAba_(ss.getSheets()[0].setName(ABA_COLETAS), colunasColetas());
  });
}

/** As duas planilhas existem (criadas na primeira chamada). */
function garantirPlanilhas_() {
  garantirAbas_(planilhaSistema_());
  planilhaColetas_();
}

/** Cria na planilha SISTEMA as abas que uma versão nova acrescentou (a planilha pode ser de uma versão anterior). */
function garantirAbas_(ss) {
  const faltam = function () {
    const tem = {};
    ss.getSheets().forEach(function (sh) { tem[sh.getName()] = true; });
    return Object.keys(CABECALHOS).filter(function (nome) { return !tem[nome]; });
  };
  if (!faltam().length) return;
  comTrava_(function () {
    faltam().forEach(function (nome) { prepararAba_(ss.insertSheet(nome), CABECALHOS[nome]); });
  });
}

function abaSistema_(nome) { return planilhaSistema_().getSheetByName(nome); }
function abaColetas_() { return planilhaColetas_().getSheetByName(ABA_COLETAS); }

function abrirOuCriar_(chave, titulo, iniciar) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(chave);
  if (id) return SpreadsheetApp.openById(id);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const outroId = props.getProperty(chave);
    if (outroId) return SpreadsheetApp.openById(outroId);
    const ss = SpreadsheetApp.create(titulo);
    iniciar(ss);
    props.setProperty(chave, ss.getId());
    return ss;
  } finally {
    lock.releaseLock();
  }
}

/** Uma aba nova tem 1000 linhas x 26 colunas; escrever fora da grade falha. Cresce antes de escrever. */
function garantirGrade_(sh, linhas, colunas) {
  if (sh.getMaxColumns() < colunas) sh.insertColumnsAfter(sh.getMaxColumns(), colunas - sh.getMaxColumns());
  if (sh.getMaxRows() < linhas) sh.insertRowsAfter(sh.getMaxRows(), linhas - sh.getMaxRows());
}

function prepararAba_(sh, colunas) {
  garantirGrade_(sh, 1, colunas.length);
  sh.getRange(1, 1, 1, colunas.length).setNumberFormat('@').setValues([colunas]).setFontWeight('bold');
  sh.setFrozenRows(1);
}

function texto_(v) {
  return v == null ? '' : String(v);
}

function cabecalhoDe_(sh) {
  const n = sh.getLastColumn();
  return n ? sh.getRange(1, 1, 1, n).getValues()[0].map(String) : [];
}

/** Linhas da aba como objetos de texto; `_linha` é o número da linha na planilha. */
function lerTabela_(sh) {
  const n = sh.getLastRow();
  if (n < 2) return [];
  const cab = cabecalhoDe_(sh);
  const valores = sh.getRange(2, 1, n - 1, cab.length).getValues();
  const saida = [];
  valores.forEach(function (linha, i) {
    if (linha.every(function (v) { return v === '' || v == null; })) return;
    const o = { _linha: i + 2 };
    cab.forEach(function (c, j) { o[c] = texto_(linha[j]); });
    saida.push(o);
  });
  return saida;
}

/** Só as colunas pedidas (por nome no cabeçalho), como objetos de texto com `_linha`. Para abas largas como COLETAS. */
function lerColunas_(sh, nomes) {
  const n = sh.getLastRow();
  if (n < 2) return [];
  const cab = cabecalhoDe_(sh);
  const blocos = nomes.map(function (nome) {
    const c = cab.indexOf(nome);
    return c < 0 ? null : sh.getRange(2, c + 1, n - 1, 1).getValues();
  });
  const saida = [];
  for (let i = 0; i < n - 1; i++) {
    const o = { _linha: i + 2 };
    let vazia = true;
    nomes.forEach(function (nome, k) {
      const v = blocos[k] ? texto_(blocos[k][i][0]) : '';
      if (v !== '') vazia = false;
      o[nome] = v;
    });
    if (!vazia) saida.push(o);
  }
  return saida;
}

/** Texto vindo de fora nunca pode virar fórmula no Sheets: o apóstrofo inicial marca texto e não volta em getValues. */
function textoSeguro_(v) {
  const t = texto_(v);
  return /^(['=+@]|-(\D|$))/.test(t) ? "'" + t : t;
}

/** Acrescenta uma linha pela posição do cabeçalho, como texto puro (códigos como "0123" não viram número). */
function acrescentarObjeto_(sh, obj) {
  const cab = cabecalhoDe_(sh);
  const linha = sh.getLastRow() + 1;
  garantirGrade_(sh, linha, cab.length);
  sh.getRange(linha, 1, 1, cab.length).setNumberFormat('@').setValues([cab.map(function (c) { return textoSeguro_(obj[c]); })]);
  return linha;
}

function atualizarObjeto_(sh, numeroLinha, parcial) {
  const cab = cabecalhoDe_(sh);
  const atual = sh.getRange(numeroLinha, 1, 1, cab.length).getValues()[0];
  const nova = cab.map(function (c, j) {
    if (Object.prototype.hasOwnProperty.call(parcial, c)) return textoSeguro_(parcial[c]);
    return typeof atual[j] === 'string' ? textoSeguro_(atual[j]) : atual[j];
  });
  sh.getRange(numeroLinha, 1, 1, cab.length).setNumberFormat('@').setValues([nova]);
}

/** Acrescenta no fim da aba as colunas que faltarem. */
function garantirColunas_(sh, colunas) {
  const cab = cabecalhoDe_(sh);
  const faltam = colunas.filter(function (c) { return cab.indexOf(c) < 0; });
  if (!faltam.length) return;
  garantirGrade_(sh, 1, cab.length + faltam.length);
  sh.getRange(1, cab.length + 1, 1, faltam.length).setNumberFormat('@').setValues([faltam]).setFontWeight('bold');
}
