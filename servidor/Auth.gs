/* Contas: código de acesso por e-mail -> senha -> token de sessão.
   Só hashes ficam nas planilhas (senha derivada, código de acesso e token). */

const ALFABETO_CODIGO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const VALIDADE_CODIGO_MS = 7 * 24 * 3600 * 1000;
const VALIDADE_SESSAO_MS = 30 * 24 * 3600 * 1000;
// A sessão só é regravada (com trava) quando o último uso registrado tem mais que isto.
const RENOVAR_SESSAO_MS = 3600 * 1000;
const MSG_LOGIN_INVALIDO = 'E-mail ou senha incorretos.';

function sha256Hex_(texto) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto);
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function hashServidor_(senhaDerivada, sal) {
  return sha256Hex_(sal + senhaDerivada);
}

/** `n` bytes aleatórios em hexadecimal (o Apps Script não tem RNG criptográfico; getUuid() é v4). */
function aleatorioHex_(n) {
  let hex = '';
  while (hex.length < n * 2) hex += Utilities.getUuid().replace(/-/g, '');
  return hex.slice(0, n * 2);
}

/** 8 símbolos do alfabeto de 32 letras/números: 256 é múltiplo de 32, então o módulo não enviesa. */
function gerarCodigoAcesso_() {
  const hex = aleatorioHex_(8);
  let codigo = '';
  for (let i = 0; i < 8; i++) codigo += ALFABETO_CODIGO.charAt(parseInt(hex.substr(i * 2, 2), 16) % 32);
  return codigo;
}

function normalizarEmail_(email) {
  return texto_(email).trim().toLowerCase();
}

function comTrava_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return fn();
  } finally {
    try {
      SpreadsheetApp.flush(); // quem entrar depois precisa ver estas gravações (getLastRow + 1)
    } finally {
      lock.releaseLock();
    }
  }
}

function usuarioPublico_(u) {
  return { idUsuario: u.idUsuario, nome: u.nome, email: u.email, perfil: u.perfil };
}

function usuarioDaLista_(u) {
  const o = usuarioPublico_(u);
  o.ativo = u.ativo === '1';
  return o;
}

function usuarioPorEmail_(email) {
  const alvo = normalizarEmail_(email);
  return lerTabela_(abaSistema_('Usuarios')).filter(function (u) { return u.email === alvo; })[0] || null;
}

function usuarioPorId_(idUsuario) {
  const u = lerTabela_(abaSistema_('Usuarios')).filter(function (x) { return x.idUsuario === texto_(idUsuario); })[0];
  if (!u) erro_('NAO_ENCONTRADO', 'Usuário não encontrado.');
  return u;
}

/** Grava um código novo (hash + validade) para a linha do usuário e devolve o código em texto. */
function emitirCodigo_(linha) {
  const codigo = gerarCodigoAcesso_();
  atualizarObjeto_(abaSistema_('Usuarios'), linha, {
    codigoHash: sha256Hex_(codigo),
    codigoExpira: new Date(Date.now() + VALIDADE_CODIGO_MS).toISOString(),
  });
  return codigo;
}

function enviarCodigo_(usuario, codigo) {
  const url = PropertiesService.getScriptProperties().getProperty('URL_APP');
  const linhas = [
    'Olá, ' + usuario.nome + '.',
    '',
    'Seu código de acesso ao Coorte é: ' + codigo,
    'Ele vale por 7 dias e só pode ser usado uma vez.',
  ];
  if (url) linhas.push('', 'Abra o aplicativo em: ' + url);
  linhas.push('', 'No aplicativo, escolha "Primeiro acesso", informe este e-mail, o código e crie sua senha.');
  MailApp.sendEmail(usuario.email, 'Coorte: seu código de acesso', linhas.join('\n'));
}

function criarSessao_(usuario) {
  const token = aleatorioHex_(32);
  const agora = new Date();
  acrescentarObjeto_(abaSistema_('Sessoes'), {
    tokenHash: sha256Hex_(token),
    idUsuario: usuario.idUsuario,
    criadoEm: agora.toISOString(),
    ultimoUso: agora.toISOString(),
    expiraEm: new Date(agora.getTime() + VALIDADE_SESSAO_MS).toISOString(),
  });
  return { token: token, usuario: usuarioPublico_(usuario) };
}

function novoUsuario_(nome, email, perfil) {
  const u = {
    idUsuario: 'U' + aleatorioHex_(4).toUpperCase(),
    nome: nome,
    email: email,
    perfil: perfil,
    ativo: '1',
    desativadoEm: '',
    hash: '',
    sal: '',
    codigoHash: '',
    codigoExpira: '',
    criadoEm: new Date().toISOString(),
  };
  const linha = acrescentarObjeto_(abaSistema_('Usuarios'), u);
  return { usuario: u, linha: linha };
}

/** Rodada pelo dono no editor do Apps Script, uma vez. Devolve o código de acesso do primeiro professor. */
function criarPrimeiroProfessor(email, nome) {
  garantirPlanilhas_();
  return comTrava_(function () {
    const existe = lerTabela_(abaSistema_('Usuarios')).some(function (u) { return u.perfil === 'professor'; });
    if (existe) throw new Error('Já existe um professor cadastrado.');
    const mail = normalizarEmail_(email);
    if (!mail || !nome) throw new Error('Informe e-mail e nome.');
    const novo = novoUsuario_(texto_(nome).trim(), mail, 'professor');
    const codigo = emitirCodigo_(novo.linha);
    registrar_(novo.usuario.idUsuario, 'criarPrimeiroProfessor', novo.usuario.idUsuario, '');
    return codigo;
  });
}

function ativarConta_(d) {
  const senha = texto_(d.senhaDerivada);
  if (!senha) erro_('DADOS', 'Senha ausente.');
  return comTrava_(function () {
    const u = usuarioPorEmail_(d.email);
    if (u && u.ativo !== '1') erro_('DESATIVADO', 'Conta desativada.');
    const codigoOk = u && u.codigoHash && u.codigoHash === sha256Hex_(texto_(d.codigo).trim().toUpperCase());
    if (!codigoOk) erro_('CODIGO', 'Código inválido ou já usado.');
    if (!(Date.parse(u.codigoExpira) >= Date.now())) erro_('CODIGO', 'Código vencido. Peça um novo ao professor.');
    const sal = aleatorioHex_(16);
    atualizarObjeto_(abaSistema_('Usuarios'), u._linha, {
      sal: sal,
      hash: hashServidor_(senha, sal),
      codigoHash: '',
      codigoExpira: '',
    });
    registrar_(u.idUsuario, 'ativarConta', u.idUsuario, '');
    return criarSessao_(u);
  });
}

function login_(d) {
  const u = usuarioPorEmail_(d.email);
  const senha = texto_(d.senhaDerivada);
  if (!u || !u.hash || !senha || u.hash !== hashServidor_(senha, u.sal)) erro_('NEGADO', MSG_LOGIN_INVALIDO);
  if (u.ativo !== '1') erro_('DESATIVADO', 'Conta desativada.');
  return comTrava_(function () {
    registrar_(u.idUsuario, 'login', u.idUsuario, '');
    return criarSessao_(u);
  });
}

function criarUsuario_(d) {
  const nome = texto_(d.nome).trim();
  const email = normalizarEmail_(d.email);
  if (!nome) erro_('DADOS', 'Informe o nome.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) erro_('DADOS', 'E-mail inválido.');
  if (d.perfil !== 'aluno' && d.perfil !== 'professor') erro_('DADOS', 'Perfil inválido.');
  const r = comTrava_(function () {
    if (usuarioPorEmail_(email)) erro_('DADOS', 'Já existe um usuário com este e-mail.');
    const novo = novoUsuario_(nome, email, d.perfil);
    const codigo = emitirCodigo_(novo.linha);
    registrar_('', 'criarUsuario', novo.usuario.idUsuario, email);
    return { usuario: novo.usuario, codigo: codigo };
  });
  enviarCodigo_(r.usuario, r.codigo);
  return { usuario: usuarioDaLista_(r.usuario), codigo: r.codigo };
}

function novoCodigo_(d) {
  const r = comTrava_(function () {
    const u = usuarioPorId_(d.idUsuario);
    if (u.ativo !== '1') erro_('DESATIVADO', 'Conta desativada.');
    const codigo = emitirCodigo_(u._linha);
    registrar_('', 'novoCodigo', u.idUsuario, '');
    return { usuario: u, codigo: codigo };
  });
  enviarCodigo_(r.usuario, r.codigo);
  return { codigo: r.codigo };
}

function desativarUsuario_(d) {
  return comTrava_(function () {
    const u = usuarioPorId_(d.idUsuario);
    atualizarObjeto_(abaSistema_('Usuarios'), u._linha, {
      ativo: '0',
      desativadoEm: new Date().toISOString(),
      codigoHash: '',
      codigoExpira: '',
    });
    registrar_('', 'desativarUsuario', u.idUsuario, '');
    return { ok: true };
  });
}

function listarUsuarios_() {
  return lerTabela_(abaSistema_('Usuarios')).map(usuarioDaLista_);
}

/** Resolve o token em usuário, vencendo a sessão quando expirada e renovando-a a cada uso (+30 dias). */
function usuarioDoToken_(token, acao) {
  const t = texto_(token);
  if (!t) erro_('SESSAO', 'Sessão inválida ou vencida.');
  const hash = sha256Hex_(t);
  // Só leitura, sem a trava: a maioria dos pedidos não grava nada aqui (um aparelho não espera o outro).
  const sessao = lerTabela_(abaSistema_('Sessoes')).filter(function (s) { return s.tokenHash === hash; })[0];
  if (!sessao || !(Date.parse(sessao.expiraEm) >= Date.now())) erro_('SESSAO', 'Sessão inválida ou vencida.');
  const usuario = lerTabela_(abaSistema_('Usuarios')).filter(function (u) { return u.idUsuario === sessao.idUsuario; })[0];
  if (!usuario) erro_('SESSAO', 'Sessão inválida ou vencida.');
  if (!(Date.now() - Date.parse(sessao.ultimoUso) < RENOVAR_SESSAO_MS)) renovarSessao_(hash);
  if (usuario.ativo !== '1' && acao !== 'enviarExame') erro_('DESATIVADO', 'Conta desativada.');
  return usuarioPublico_(usuario);
}

/** Estende a sessão (último uso + 30 dias). Relê a aba dentro da trava: o número da linha pode ter mudado. */
function renovarSessao_(tokenHash) {
  comTrava_(function () {
    const sh = abaSistema_('Sessoes');
    const sessao = lerTabela_(sh).filter(function (s) { return s.tokenHash === tokenHash; })[0];
    if (!sessao) return;
    const agora = Date.now();
    atualizarObjeto_(sh, sessao._linha, {
      ultimoUso: new Date(agora).toISOString(),
      expiraEm: new Date(agora + VALIDADE_SESSAO_MS).toISOString(),
    });
  });
}
