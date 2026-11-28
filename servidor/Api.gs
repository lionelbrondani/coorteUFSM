/* Rota única do app da Web: doPost recebe { acao, token, dados } e devolve sempre JSON.
   Cada arquivo de ação registra as suas em ACOES: ACOES.nome = { fn, publica, perfil }.
   Este arquivo precisa ser carregado antes dos que acrescentam ações. */

const ACOES = {};

function doGet() {
  return json_({ ok: true, servico: 'coorte' });
}

function doPost(e) {
  let resposta;
  try {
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
  const def = Object.prototype.hasOwnProperty.call(ACOES, pedido.acao) ? ACOES[pedido.acao] : null;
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

function respostaDeErro_(err) {
  const msg = String(err && err.message ? err.message : err);
  if (msg.indexOf('COORTE:') === 0) {
    try {
      const o = JSON.parse(msg.slice(7));
      return { ok: false, codigo: o.codigo, mensagem: o.mensagem, definitivo: o.definitivo };
    } catch (x) { /* cai no erro interno */ }
  }
  registrar_('', 'erro', 'INTERNO', msg);
  return { ok: false, codigo: 'INTERNO', mensagem: 'Erro interno do servidor.', definitivo: false };
}

function erro_(codigo, mensagem) {
  throw new Error('COORTE:' + JSON.stringify({ codigo: codigo, mensagem: mensagem, definitivo: codigo !== 'SESSAO' }));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
