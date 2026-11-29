/* Pacientes (aba identificada do SISTEMA) e sincronização do cache do aplicativo. */

const CAMPOS_PACIENTE_SYNC = ['codigo', 'nome', 'nascimento', 'sexo', 'whatsapp', 'responsavel', 'telefoneResponsavel', 'escola', 'turma', 'situacao'];
const CAMPOS_EXAME_SYNC = ['idExame', 'codigoPaciente', 'dataExame', 'recebidoEm', 'IPV_pct', 'ISG_pct', 'PS_media', 'ICDAS_lesoes'];
const CAMPOS_PACIENTE_CADASTRO = ['nome', 'nascimento', 'sexo', 'whatsapp', 'responsavel', 'telefoneResponsavel', 'escola', 'turma', 'endereco', 'observacoes'];

/** Código XXXX-XXXX (alfabeto sem ambíguos) que ainda não existe na aba Pacientes. */
function novoCodigoPaciente_() {
  const existentes = {};
  lerTabela_(abaSistema_('Pacientes')).forEach(function (p) { existentes[p.codigo] = true; });
  for (let i = 0; i < 100; i++) {
    const c = gerarCodigoAcesso_();
    const codigo = c.slice(0, 4) + '-' + c.slice(4);
    if (!existentes[codigo]) return codigo;
  }
  throw new Error('Não foi possível gerar um código de paciente único.');
}

/** AAAA-MM-DD de calendário real? Devolve [ano, mes, dia] ou null. */
function partesData_(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto_(s));
  if (!m) return null;
  const a = Number(m[1]), me = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(a, me - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== me - 1 || dt.getUTCDate() !== d) return null;
  return [a, me, d];
}

/** Meses completos entre o nascimento e a data do exame; '' se faltar ou for inválida alguma data. */
function idadeMeses_(nascimento, dataExame) {
  const n = partesData_(nascimento);
  const e = partesData_(dataExame);
  if (!n || !e) return '';
  let meses = (e[0] - n[0]) * 12 + (e[1] - n[1]);
  if (e[2] < n[2]) meses -= 1;
  return meses;
}

function cadastrarPaciente_(d, usuario) {
  const dados = d.paciente && typeof d.paciente === 'object' ? d.paciente : {};
  const nome = texto_(dados.nome).trim();
  if (!nome) erro_('DADOS', 'Informe o nome do paciente.');
  if (!partesData_(dados.nascimento)) erro_('DADOS', 'Data de nascimento inválida (use AAAA-MM-DD).');
  return comTrava_(function () {
    const p = {};
    CAMPOS_PACIENTE_CADASTRO.forEach(function (c) { p[c] = texto_(dados[c]).trim(); });
    p.codigo = novoCodigoPaciente_();
    p.ativo = '1';
    p.situacao = 'ativo';
    p.criadoPor = usuario.idUsuario;
    p.criadoEm = new Date().toISOString();
    acrescentarObjeto_(abaSistema_('Pacientes'), p);
    registrar_(usuario.idUsuario, 'cadastrar paciente', p.codigo, '');
    return { codigo: p.codigo };
  });
}

function recortar_(obj, campos) {
  const o = {};
  campos.forEach(function (c) { o[c] = obj[c]; });
  return o;
}

function sincronizar_(d, usuario) {
  const ativa = lerTabela_(abaSistema_('Ondas')).filter(function (o) { return o.ativa === '1'; })[0];
  const pacientes = lerTabela_(abaSistema_('Pacientes'))
    .filter(function (p) { return p.situacao !== 'recusado'; })
    .map(function (p) { return recortar_(p, CAMPOS_PACIENTE_SYNC); });
  const usuarios = lerTabela_(abaSistema_('Usuarios'))
    .filter(function (u) { return u.ativo === '1'; })
    .map(function (u) { return { idUsuario: u.idUsuario, nome: u.nome }; });
  const comFicha = idsComFicha_();
  const meusExames = lerColunas_(abaColetas_(), ['aluno', 'atual'].concat(CAMPOS_EXAME_SYNC))
    .filter(function (x) { return x.aluno === usuario.idUsuario && x.atual === '1'; })
    .map(function (x) {
      const o = recortar_(x, CAMPOS_EXAME_SYNC);
      o.temPdf = comFicha[x.idExame] === true;
      return o;
    });
  registrar_(usuario.idUsuario, 'sincronizar', usuario.idUsuario, '');
  return {
    usuario: usuario,
    onda: ativa ? ativa.onda : '',
    servidorEm: new Date().toISOString(),
    pacientes: pacientes,
    usuarios: usuarios,
    meusExames: meusExames,
  };
}
