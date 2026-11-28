/* Recebimento de exames. Requisito nº 1: nenhum exame coletado pode ser perdido nem duplicado.
   Toda gravação (inclusive a cópia bruta em Recebidos) acontece dentro de uma única trava,
   porque acrescentarObjeto_ usa getLastRow()+1 e o Apps Script atende pedidos em paralelo. */

const LIMITE_JSON_RECEBIDO = 45000; // uma célula do Sheets aceita no máximo 50.000 caracteres
const RE_ID_EXAME = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/;
const RE_ID_ENVIO = /^[A-Za-z0-9-]{8,64}$/;
const RE_CODIGO_PACIENTE = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;
const RE_CODIGO_PROVISORIO = /^P-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;
const CAMPOS_PACIENTE_NOVO = ['nome', 'nascimento', 'sexo', 'whatsapp', 'responsavel', 'telefoneResponsavel', 'escola'];

function ehObjeto_(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function ehPerio_(v) {
  return typeof v === 'number' && Math.floor(v) === v && v >= 0 && v <= 12;
}

function dado_(cond, mensagem) {
  if (!cond) erro_('DADOS', mensagem);
}

/** Valida a forma do envio; lança DADOS na primeira violação. Não consulta planilhas. */
function validarEnvio_(envio) {
  dado_(ehObjeto_(envio), 'Envio inválido.');
  dado_(typeof envio.idExame === 'string' && RE_ID_EXAME.test(envio.idExame), 'idExame inválido.');
  dado_(typeof envio.idEnvio === 'string' && RE_ID_ENVIO.test(envio.idEnvio), 'idEnvio inválido.');
  dado_(typeof envio.dataExame === 'string' && partesData_(envio.dataExame), 'dataExame inválida (use AAAA-MM-DD).');
  const cod = envio.codigoPaciente;
  dado_(typeof cod === 'string' && (RE_CODIGO_PACIENTE.test(cod) || RE_CODIGO_PROVISORIO.test(cod)), 'Código de paciente inválido.');
  if (RE_CODIGO_PROVISORIO.test(cod)) {
    const pn = envio.pacienteNovo;
    dado_(ehObjeto_(pn) && texto_(pn.nome).trim() && partesData_(pn.nascimento), 'Paciente provisório exige nome e nascimento.');
  } else {
    dado_(envio.pacienteNovo == null, 'pacienteNovo só vale com código provisório (P-).');
  }

  const sitios = {};
  const faces = {};
  DENTES.forEach(function (d) {
    sitiosDoDente(d).forEach(function (s) { sitios[s.chave] = true; });
    faces[d] = true;
  });

  dado_(ehObjeto_(envio.dentes), 'dentes inválido.');
  Object.keys(envio.dentes).forEach(function (d) {
    dado_(faces[d] === true, 'Dente desconhecido: ' + d);
    dado_(['p', 'a', 'd', 'x'].indexOf(envio.dentes[d]) >= 0, 'Estado de dente inválido em ' + d);
  });

  const supra = envio.supra == null ? {} : envio.supra;
  dado_(ehObjeto_(supra), 'supra inválido.');
  Object.keys(supra).forEach(function (sec) {
    dado_(['ipv', 'isg', 'frp'].indexOf(sec) >= 0 && ehObjeto_(supra[sec]), 'Seção supra inválida: ' + sec);
    Object.keys(supra[sec]).forEach(function (k) {
      dado_(sitios[k] === true && supra[sec][k] === 1, 'Valor supra inválido: ' + sec + ' ' + k);
    });
  });

  const sub = envio.sub == null ? {} : envio.sub;
  dado_(ehObjeto_(sub), 'sub inválido.');
  Object.keys(sub).forEach(function (sec) {
    dado_(['ps', 'nic', 'ss'].indexOf(sec) >= 0 && ehObjeto_(sub[sec]), 'Seção sub inválida: ' + sec);
    Object.keys(sub[sec]).forEach(function (k) {
      dado_(sitios[k] === true, 'Sítio desconhecido: ' + k);
      if (sec === 'ss') dado_(sub[sec][k] === 1, 'Valor SS inválido em ' + k);
      else dado_(ehPerio_(sub[sec][k]), 'Valor de ' + sec.toUpperCase() + ' deve ser inteiro de 0 a 12 (' + k + ').');
    });
  });

  const icdas = envio.icdas == null ? {} : envio.icdas;
  dado_(ehObjeto_(icdas), 'icdas inválido.');
  Object.keys(icdas).forEach(function (d) {
    dado_(faces[d] === true && ehObjeto_(icdas[d]), 'Dente ICDAS inválido: ' + d);
    Object.keys(icdas[d]).forEach(function (f) {
      const c = icdas[d][f];
      dado_(FACES_ICDAS.indexOf(f) >= 0 && ehObjeto_(c), 'Face ICDAS inválida: ' + d + ' ' + f);
      dado_(['', '0', '1', '2', '3', '4', '5', '6'].indexOf(c.s) >= 0, 'ICDAS s inválido em ' + d + ' ' + f);
      dado_(c.a === undefined || ['', 'a', 'i'].indexOf(c.a) >= 0, 'ICDAS a inválido em ' + d + ' ' + f);
      dado_(c.r === undefined || ['', 'CIV', 'RC', 'AMG', 'RP'].indexOf(c.r) >= 0, 'ICDAS r inválido em ' + d + ' ' + f);
    });
  });
}

/** Resultado de um envio já gravado. O código do paciente vem de quem chama (cópia bruta em Recebidos ou célula de COLETAS). */
function resultadoGravado_(idExame, codigoPaciente) {
  return { idExame: idExame, codigoPaciente: codigoPaciente, repetido: true };
}

/** Número da linha de Recebidos já 'gravado' com este idEnvio (lê só as colunas idEnvio e resultado), ou 0. */
function linhaGravada_(idEnvio, ignorar) {
  const sh = abaSistema_('Recebidos');
  const n = sh.getLastRow();
  if (n < 2) return 0;
  const cab = cabecalhoDe_(sh);
  const ci = cab.indexOf('idEnvio');
  const cr = cab.indexOf('resultado');
  const ids = sh.getRange(2, ci + 1, n - 1, 1).getValues();
  const res = sh.getRange(2, cr + 1, n - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (i + 2 !== ignorar && texto_(ids[i][0]) === idEnvio && texto_(res[i][0]) === 'gravado') return i + 2;
  }
  return 0;
}

function lerCelula_(sh, linha, coluna) {
  const c = cabecalhoDe_(sh).indexOf(coluna);
  return texto_(sh.getRange(linha, c + 1, 1, 1).getValues()[0][0]);
}

/** Cria o paciente provisório (situacao 'aguardando') se o código ainda não existir; devolve a linha de Pacientes. */
function pacienteDoEnvio_(envio, idAutor) {
  const sh = abaSistema_('Pacientes');
  const existente = lerTabela_(sh).filter(function (p) { return p.codigo === envio.codigoPaciente; })[0];
  if (existente) return existente;
  dado_(RE_CODIGO_PROVISORIO.test(envio.codigoPaciente) && ehObjeto_(envio.pacienteNovo), 'Paciente não encontrado.');
  const p = {};
  CAMPOS_PACIENTE_NOVO.forEach(function (c) { p[c] = texto_(envio.pacienteNovo[c]).trim(); });
  p.codigo = envio.codigoPaciente;
  p.ativo = '1';
  p.situacao = 'aguardando';
  p.criadoPor = idAutor;
  p.criadoEm = new Date().toISOString();
  acrescentarObjeto_(sh, p);
  return p;
}

/** Caminho único de recebimento (aluno e importação). `autor` é o idUsuario; `importacao` dispensa o token. */
function receberEnvio_(envio, autor, importacao) {
  return comTrava_(function () {
    // 1) Cópia bruta primeiro, antes de qualquer validação.
    const bruto = JSON.stringify(envio === undefined ? null : envio);
    const grande = bruto.length > LIMITE_JSON_RECEBIDO;
    const idEnvio = ehObjeto_(envio) ? texto_(envio.idEnvio) : '';
    const linhaRecebido = acrescentarObjeto_(abaSistema_('Recebidos'), {
      recebidoEm: new Date().toISOString(),
      idEnvio: idEnvio,
      idUsuario: texto_(autor),
      json: grande ? bruto.slice(0, LIMITE_JSON_RECEBIDO) : bruto,
      resultado: 'recebido',
    });
    const marcar = function (resultado) {
      atualizarObjeto_(abaSistema_('Recebidos'), linhaRecebido, { resultado: resultado });
    };
    try {
      if (grande) erro_('DADOS', 'envio grande demais');

      // 2) Idempotência por idEnvio.
      if (RE_ID_ENVIO.test(idEnvio)) {
        const linhaAnterior = linhaGravada_(idEnvio, linhaRecebido);
        if (linhaAnterior) {
          let antigo = {};
          try { antigo = JSON.parse(lerCelula_(abaSistema_('Recebidos'), linhaAnterior, 'json')); } catch (x) { /* usa o que houver */ }
          const r = resultadoGravado_(texto_(antigo.idExame), texto_(antigo.codigoPaciente));
          marcar('repetido');
          return r;
        }
      }

      // 3) Validação.
      validarEnvio_(envio);
      let usuario = null;
      if (importacao) {
        usuario = lerTabela_(abaSistema_('Usuarios')).filter(function (u) { return u.idUsuario === texto_(envio.idUsuario); })[0];
        if (!usuario) erro_('NAO_ENCONTRADO', 'Autor do exame não encontrado.');
      } else {
        dado_(envio.idUsuario === autor, 'O exame pertence a outro usuário.');
        usuario = usuarioPorId_(autor);
      }
      if (usuario.ativo !== '1') {
        const inicio = Date.parse(envio.iniciadoEm);
        const corte = Date.parse(usuario.desativadoEm);
        dado_(inicio < corte, 'Usuário desativado antes do início deste exame.');
      }

      // (b) Mesmo idExame já em COLETAS, vindo de outro envio.
      const linhaExame = lerColunas_(abaColetas_(), ['idExame']).filter(function (x) { return x.idExame === envio.idExame; })[0];
      if (linhaExame) {
        const r = resultadoGravado_(envio.idExame, lerCelula_(abaColetas_(), linhaExame._linha, 'codigoPaciente') || envio.codigoPaciente);
        marcar('repetido');
        return r;
      }

      // 4) Paciente provisório.
      const paciente = pacienteDoEnvio_(envio, usuario.idUsuario);

      // 5) COLETAS, por cabeçalho.
      const sh = abaColetas_();
      garantirColunas_(sh, colunasColetas());
      acrescentarObjeto_(sh, linhaColetas(envio, {
        idExame: envio.idExame,
        versao: 1,
        atual: 1,
        codigoPaciente: envio.codigoPaciente,
        pacienteProvisorio: RE_CODIGO_PROVISORIO.test(envio.codigoPaciente) ? 1 : 0,
        onda: envio.onda,
        idadeMeses: idadeMeses_(paciente.nascimento, envio.dataExame),
        sexo: paciente.sexo,
        aluno: usuario.idUsuario,
        recebidoEm: new Date().toISOString(),
      }));

      // 6) Fechamento.
      marcar('gravado');
      registrar_(usuario.idUsuario, 'enviar exame', envio.idExame, '');
      return { idExame: envio.idExame, codigoPaciente: envio.codigoPaciente, repetido: false };
    } catch (err) {
      const d = detalheDoErro_(err);
      try { marcar('erro: ' + d.codigo + ' ' + d.mensagem.slice(0, 500)); } catch (x) { /* o erro original prevalece */ }
      throw err;
    }
  });
}

function enviarExame_(d, usuario) {
  return receberEnvio_(d.envio, usuario.idUsuario, false);
}

function importarBackup_(d, usuario) {
  const itens = Array.isArray(d.itens) ? d.itens : erro_('DADOS', 'Informe a lista de itens.');
  const resultados = itens.map(function (envio) {
    const idEnvio = ehObjeto_(envio) ? texto_(envio.idEnvio) : '';
    try {
      const r = receberEnvio_(envio, ehObjeto_(envio) ? envio.idUsuario : '', true);
      return { idEnvio: idEnvio, ok: true, idExame: r.idExame, repetido: r.repetido };
    } catch (err) {
      const e = detalheDoErro_(err);
      return { idEnvio: idEnvio, ok: false, codigo: e.codigo, mensagem: e.mensagem };
    }
  });
  registrar_(usuario.idUsuario, 'importar backup', itens.length, resultados.filter(function (r) { return r.ok; }).length + ' ok');
  return { resultados: resultados };
}
