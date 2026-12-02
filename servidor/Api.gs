/* Rota única do app da Web: doPost recebe { acao, token, dados } e devolve sempre JSON.
   O Apps Script não garante a ordem de carga dos arquivos: nenhum código de nível superior pode ler
   valores de outro arquivo. Por isso as ações ficam em acoes_(), resolvida a cada pedido.
   Cada tarefa acrescenta as suas ali: nome: { fn, publica, perfil }. */

function acoes_() {
  return {
    ativarConta: { fn: ativarConta_, publica: true },
    login: { fn: login_, publica: true },
    criarUsuario: { fn: criarUsuario_, perfil: 'professor' },
    novoCodigo: { fn: novoCodigo_, perfil: 'professor' },
    desativarUsuario: { fn: desativarUsuario_, perfil: 'professor' },
    listarUsuarios: { fn: listarUsuarios_, perfil: 'professor' },
    cadastrarPaciente: { fn: cadastrarPaciente_, perfil: 'professor' },
    sincronizar: { fn: sincronizar_ },
    enviarExame: { fn: enviarExame_ },
    obterExame: { fn: obterExame_ },
    listarExames: { fn: listarExames_, perfil: 'professor' },
    salvarFichaPdf: { fn: salvarFichaPdf_ },
    importarBackup: { fn: importarBackup_, perfil: 'professor' },
  };
}

function doGet() {
  return json_({ ok: true, servico: 'coorte' });
}

function doPost(e) {
  let resposta;
  esquecerPlanilhas_();
  try {
    garantirPlanilhas_();
    resposta = { ok: true, dados: despachar_(e) };
  } catch (err) {
    resposta = respostaDeErro_(err);
  }
  return json_(resposta);
}

function despachar_(e) {
  let pedido;
  try {
    pedido = JSON.parse(e && e.postData && e.postData.contents);
  } catch (x) {
    pedido = null;
  }
  if (!pedido || typeof pedido !== 'object') erro_('DADOS', 'Pedido inválido.');
  const acoes = acoes_();
  const def = Object.prototype.hasOwnProperty.call(acoes, pedido.acao) ? acoes[pedido.acao] : null;
  if (!def) erro_('DADOS', 'Ação desconhecida.');
  let usuario = null;
  if (!def.publica) {
    usuario = usuarioDoToken_(pedido.token, pedido.acao);
    if (def.perfil === 'professor' && usuario.perfil !== 'professor') {
      erro_('NEGADO', 'Apenas o professor pode fazer isto.');
    }
  }
  return def.fn(pedido.dados || {}, usuario);
}

/** { codigo, mensagem, definitivo, interno } de um erro lançado por erro_(); qualquer outro erro é INTERNO. */
function detalheDoErro_(err) {
  const msg = String(err && err.message ? err.message : err);
  if (msg.indexOf('COORTE:') === 0) {
    try {
      const o = JSON.parse(msg.slice(7));
      return { codigo: o.codigo, mensagem: o.mensagem, definitivo: o.definitivo, interno: false };
    } catch (x) { /* cai no erro interno */ }
  }
  return { codigo: 'INTERNO', mensagem: msg, definitivo: false, interno: true };
}

function respostaDeErro_(err) {
  const d = detalheDoErro_(err);
  if (!d.interno) return { ok: false, codigo: d.codigo, mensagem: d.mensagem, definitivo: d.definitivo };
  registrar_('', 'erro', 'INTERNO', d.mensagem);
  return { ok: false, codigo: 'INTERNO', mensagem: 'Erro interno do servidor.', definitivo: false };
}

function erro_(codigo, mensagem) {
  throw new Error('COORTE:' + JSON.stringify({ codigo: codigo, mensagem: mensagem, definitivo: codigo !== 'SESSAO' }));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
