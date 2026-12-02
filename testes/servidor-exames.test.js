import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarServidor } from '../tools/carregar-servidor.js';
import { exameDeTeste } from './apoio.js';
import { DENTES, FACES_ICDAS, sitiosDoDente } from '../app/js/esquema.js';

const T0 = Date.parse('2027-03-10T12:00:00Z');

function cenario() {
  const s = carregarServidor({ agora: T0 });
  s.chamar('naoExiste', {});
  const codigo = s.avaliar("criarPrimeiroProfessor('prof@exemplo.com', 'Profa. Ana')");
  const prof = s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'p' }).dados;
  const c = s.chamar('criarUsuario', { nome: 'Beto', email: 'beto@exemplo.com', perfil: 'aluno' }, prof.token).dados;
  const aluno = s.chamar('ativarConta', { email: 'beto@exemplo.com', codigo: c.codigo, senhaDerivada: 'a' }).dados;
  const paciente = s.chamar('cadastrarPaciente', { paciente: { nome: 'Maria Silva', nascimento: '2012-03-15', sexo: 'F' } }, prof.token).dados.codigo;
  const envio = sobrescrever => exameDeTeste(Object.assign({ idExame: 'EXAME2345ABC', idEnvio: 'envio-0001', idUsuario: aluno.usuario.idUsuario, codigoPaciente: paciente }, sobrescrever));
  const tabela = (aba, sistema = true) => s.avaliar(`lerTabela_(${sistema ? `abaSistema_('${aba}')` : 'abaColetas_()'})`);
  return { s, prof, aluno, paciente, envio, tabela };
}

const PROVISORIO = 'P-2345-ABCD';
const NOVO = { nome: 'Joana Souza', nascimento: '2013-06-20', sexo: 'F', whatsapp: '5555999990000', responsavel: 'Mãe', telefoneResponsavel: '5555', escola: 'E2' };

test('envio válido → 1 linha em COLETAS e 1 em Recebidos gravado', () => {
  const { s, aluno, paciente, envio, tabela } = cenario();
  const r = s.chamar('enviarExame', { envio: envio() }, aluno.token);
  assert.equal(r.ok, true);
  assert.deepEqual(r.dados, { idExame: 'EXAME2345ABC', codigoPaciente: paciente, repetido: false });
  const col = tabela('', false);
  assert.equal(col.length, 1);
  assert.equal(col[0].versao, '1');
  assert.equal(col[0].atual, '1');
  assert.equal(col[0].pacienteProvisorio, '0');
  assert.equal(col[0].aluno, aluno.usuario.idUsuario);
  assert.equal(col[0].idadeMeses, '176');
  assert.equal(col[0].sexo, 'F');
  const rec = tabela('Recebidos');
  assert.equal(rec.length, 1);
  assert.equal(rec[0].resultado, 'gravado');
  assert.equal(JSON.parse(rec[0].json).idEnvio, 'envio-0001');
  assert.equal(tabela('Log').filter(l => l.acao === 'enviar exame' && l.alvo === 'EXAME2345ABC').length, 1);
});

test('mesmo idEnvio 2x → 1 linha em COLETAS, mesmo idExame, repetido', () => {
  const { s, aluno, envio, tabela } = cenario();
  const a = s.chamar('enviarExame', { envio: envio() }, aluno.token).dados;
  const b = s.chamar('enviarExame', { envio: envio() }, aluno.token).dados;
  assert.equal(b.repetido, true);
  assert.equal(b.idExame, a.idExame);
  assert.equal(b.codigoPaciente, a.codigoPaciente);
  assert.equal(tabela('', false).length, 1);
  assert.equal(tabela('Recebidos').map(r => r.resultado).join(), 'gravado,repetido');
});

test('mesmo idExame com outro idEnvio → repetido, sem segunda linha', () => {
  const { s, aluno, envio, tabela } = cenario();
  s.chamar('enviarExame', { envio: envio() }, aluno.token);
  const b = s.chamar('enviarExame', { envio: envio({ idEnvio: 'envio-outro-2' }) }, aluno.token);
  assert.equal(b.ok, true);
  assert.equal(b.dados.repetido, true);
  assert.equal(tabela('', false).length, 1);
});

test('PS = 13 → DADOS, mas o bruto fica em Recebidos com o erro', () => {
  const { s, aluno, envio, tabela } = cenario();
  const e = envio({ sub: { ps: { '16_V_D': 13 }, nic: {}, ss: {} } });
  const r = s.chamar('enviarExame', { envio: e }, aluno.token);
  assert.equal(r.ok, false);
  assert.equal(r.codigo, 'DADOS');
  assert.equal(tabela('', false).length, 0);
  const rec = tabela('Recebidos');
  assert.equal(rec.length, 1);
  assert.match(rec[0].resultado, /^erro: DADOS /);
  assert.equal(JSON.parse(rec[0].json).sub.ps['16_V_D'], 13);
});

test('valores do periograma como texto ou decimais → DADOS', () => {
  const { s, aluno, envio } = cenario();
  for (const v of ['3', 2.5, -1]) {
    const r = s.chamar('enviarExame', { envio: envio({ sub: { ps: { '16_V_D': v }, nic: {}, ss: {} } }) }, aluno.token);
    assert.equal(r.codigo, 'DADOS');
  }
});

test('formatos inválidos → DADOS e ficam em Recebidos', () => {
  const { s, aluno, envio, tabela } = cenario();
  const ruins = [
    { idExame: 'curto' }, { idExame: 'EXAME2345A0' }, { idEnvio: 'a b' }, { idEnvio: 'abc' },
    { dataExame: '2026-02-30' }, { dataExame: '28/11/2026' }, { codigoPaciente: 'abcd-2345' },
    { codigoPaciente: PROVISORIO, pacienteNovo: null }, { codigoPaciente: PROVISORIO, pacienteNovo: { nome: 'X' } },
    { codigoPaciente: 'ZZZZ-ZZZZ' }, { codigoPaciente: 'ZZZZ-ZZZZ', pacienteNovo: NOVO },
    { dentes: Object.assign({}, envio().dentes, { 16: 'q' }) },
    { supra: { ipv: { '16_V_D': 2 }, isg: {}, frp: {} } },
    { icdas: { 16: { O: { s: '7', a: '', r: '' } } } },
    { icdas: { 16: { O: { s: '2', a: 'x', r: '' } } } },
    { icdas: { 16: { O: { s: '2', a: '', r: 'XX' } } } },
    { idUsuario: 'OUTRO' },
  ];
  ruins.forEach((r, i) => {
    const res = s.chamar('enviarExame', { envio: envio(r) }, aluno.token);
    assert.equal(res.codigo, 'DADOS', JSON.stringify(r));
    assert.equal(tabela('Recebidos').length, i + 1);
  });
  assert.equal(tabela('', false).length, 0);
});

test('pacienteNovo → paciente aguardando criado e pacienteProvisorio = 1', () => {
  const { s, aluno, envio, tabela } = cenario();
  const r = s.chamar('enviarExame', { envio: envio({ codigoPaciente: PROVISORIO, pacienteNovo: NOVO }) }, aluno.token);
  assert.equal(r.ok, true);
  const p = tabela('Pacientes').find(x => x.codigo === PROVISORIO);
  assert.equal(p.situacao, 'aguardando');
  assert.equal(p.nome, 'Joana Souza');
  assert.equal(p.criadoPor, aluno.usuario.idUsuario);
  const col = tabela('', false)[0];
  assert.equal(col.pacienteProvisorio, '1');
  assert.equal(col.idadeMeses, '161');
  assert.equal(col.sexo, 'F');
});

test('dois exames com o mesmo pacienteNovo → um só paciente', () => {
  const { s, aluno, envio, tabela } = cenario();
  s.chamar('enviarExame', { envio: envio({ codigoPaciente: PROVISORIO, pacienteNovo: NOVO }) }, aluno.token);
  const r = s.chamar('enviarExame', { envio: envio({ idExame: 'EXAME2345ACD', idEnvio: 'envio-0002', codigoPaciente: PROVISORIO, pacienteNovo: NOVO }) }, aluno.token);
  assert.equal(r.ok, true);
  assert.equal(tabela('Pacientes').filter(x => x.codigo === PROVISORIO).length, 1);
  assert.equal(tabela('', false).length, 2);
});

test('COLETAS não contém o nome do paciente em nenhuma célula', () => {
  const { s, aluno, envio, tabela } = cenario();
  s.chamar('enviarExame', { envio: envio({ codigoPaciente: PROVISORIO, pacienteNovo: NOVO }) }, aluno.token);
  s.chamar('enviarExame', { envio: envio({ idExame: 'EXAME2345ACD', idEnvio: 'envio-0002' }) }, aluno.token);
  const celulas = tabela('', false).flatMap(l => Object.values(l)).join('|');
  for (const proibido of ['Joana', 'Souza', 'Maria', 'Silva', '2013-06-20', '2012-03-15', '5555999990000']) {
    assert.equal(celulas.includes(proibido), false, proibido);
  }
});

test('usuário desativado: aceito se o exame começou antes; DADOS se começou depois', () => {
  const { s, prof, aluno, envio, tabela } = cenario();
  s.relogio.definir(Date.parse('2026-11-28T11:00:00Z'));
  s.chamar('desativarUsuario', { idUsuario: aluno.usuario.idUsuario }, prof.token);
  s.relogio.definir(T0);
  const antes = s.chamar('enviarExame', { envio: envio({ iniciadoEm: '2026-11-28T10:00:00.000Z' }) }, aluno.token);
  assert.equal(antes.ok, true);
  const depois = s.chamar('enviarExame', { envio: envio({ idExame: 'EXAME2345ACD', idEnvio: 'envio-0002', iniciadoEm: '2026-11-28T12:00:00.000Z' }) }, aluno.token);
  assert.equal(depois.codigo, 'DADOS');
  assert.equal(tabela('', false).length, 1);
  assert.match(tabela('Recebidos')[1].resultado, /^erro: DADOS /);
  // outras ações continuam bloqueadas
  assert.equal(s.chamar('sincronizar', {}, aluno.token).codigo, 'DESATIVADO');
});

test('envio com JSON acima de 45000 caracteres → DADOS, 45000 chars guardados', () => {
  const { s, aluno, envio, tabela } = cenario();
  const r = s.chamar('enviarExame', { envio: envio({ examinador: 'x'.repeat(46000) }) }, aluno.token);
  assert.equal(r.codigo, 'DADOS');
  const rec = tabela('Recebidos');
  assert.equal(rec.length, 1);
  assert.equal(rec[0].json.length, 45000);
  assert.equal(rec[0].resultado, 'erro: DADOS envio grande demais');
  assert.equal(tabela('', false).length, 0);
});

function envioMaximo(base) {
  const dentes = {}, ipv = {}, isg = {}, frp = {}, ps = {}, nic = {}, ss = {}, icdas = {};
  DENTES.forEach(d => {
    dentes[d] = 'p';
    sitiosDoDente(d).forEach(si => { ipv[si.chave] = 1; isg[si.chave] = 1; frp[si.chave] = 1; ps[si.chave] = 12; nic[si.chave] = 12; ss[si.chave] = 1; });
    icdas[d] = {};
    FACES_ICDAS.forEach(f => { icdas[d][f] = { s: '6', a: 'a', r: 'AMG' }; });
  });
  const longo = 'ç'.repeat(200);
  return Object.assign({}, base, {
    codigoPaciente: PROVISORIO,
    pacienteNovo: { nome: longo, nascimento: '2013-06-20', sexo: 'F', whatsapp: longo, responsavel: longo, telefoneResponsavel: longo, escola: longo },
    examinador: longo, anotador: longo, dentes, supra: { ipv, isg, frp }, sub: { ps, nic, ss }, icdas,
    naoRealizadas: { supra: longo, sub: longo, icdas: longo },
  });
}

test('envio máximo cabe com folga numa célula (< 45000) e é aceito', () => {
  const { s, aluno, envio, tabela } = cenario();
  const e = envioMaximo(envio());
  assert.ok(JSON.stringify(e).length < 45000, String(JSON.stringify(e).length));
  const r = s.chamar('enviarExame', { envio: e }, aluno.token);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(tabela('Recebidos')[0].resultado, 'gravado');
  assert.equal(tabela('Recebidos')[0].json.length, JSON.stringify(e).length);
});

test('importarBackup: professor apenas; 2 itens (1 já enviado) → 2 ok e nenhuma duplicata', () => {
  const { s, prof, aluno, envio, tabela } = cenario();
  s.chamar('enviarExame', { envio: envio() }, aluno.token);
  assert.equal(s.chamar('importarBackup', { itens: [] }, aluno.token).codigo, 'NEGADO');
  const itens = [envio(), envio({ idExame: 'EXAME2345ACD', idEnvio: 'envio-0002' })];
  const r = s.chamar('importarBackup', { itens }, prof.token);
  assert.equal(r.ok, true);
  assert.deepEqual(r.dados.resultados.map(x => [x.idEnvio, x.ok]), [['envio-0001', true], ['envio-0002', true]]);
  assert.equal(r.dados.resultados[0].idExame, 'EXAME2345ABC');
  assert.equal(tabela('', false).length, 2);
  assert.equal(tabela('', false).filter(l => l.aluno === aluno.usuario.idUsuario).length, 2);
  assert.equal(tabela('Log').filter(l => l.acao === 'importar backup').length, 1);
});

test('importarBackup: autor inexistente e item inválido viram erro por item, sem lançar', () => {
  const { s, prof, envio, tabela } = cenario();
  const r = s.chamar('importarBackup', { itens: [
    envio({ idUsuario: 'UFANTASMA' }),
    envio({ idEnvio: 'envio-0003', idExame: 'EXAME2345ADE', idUsuario: tabela('Usuarios')[0].idUsuario, dataExame: 'x' }),
    null,
  ] }, prof.token);
  assert.equal(r.ok, true);
  assert.deepEqual(r.dados.resultados.map(x => [x.ok, x.codigo]), [[false, 'NAO_ENCONTRADO'], [false, 'DADOS'], [false, 'DADOS']]);
  assert.equal(tabela('', false).length, 0);
  assert.equal(tabela('Recebidos').length, 3);
});

test('importarBackup respeita a regra de data do usuário desativado', () => {
  const { s, prof, aluno, envio, tabela } = cenario();
  s.chamar('desativarUsuario', { idUsuario: aluno.usuario.idUsuario }, prof.token);
  const r = s.chamar('importarBackup', { itens: [
    envio({ iniciadoEm: '2026-11-28T10:00:00.000Z' }),
    envio({ idExame: 'EXAME2345ACD', idEnvio: 'envio-0002', iniciadoEm: '2027-04-01T12:00:00.000Z' }),
  ] }, prof.token);
  assert.equal(r.dados.resultados.map(x => x.ok).join(), 'true,false');
  assert.equal(tabela('', false).length, 1);
});

test('pacienteNovo com código comum → DADOS e nenhum paciente criado', () => {
  const { s, aluno, envio, tabela } = cenario();
  const antes = tabela('Pacientes').length;
  assert.equal(s.chamar('enviarExame', { envio: envio({ codigoPaciente: 'ZZZZ-ZZZZ', pacienteNovo: NOVO }) }, aluno.token).codigo, 'DADOS');
  assert.equal(tabela('Pacientes').length, antes);
});

test('face ICDAS só com restauração (s vazio) é aceita', () => {
  const { s, aluno, envio, tabela } = cenario();
  const r = s.chamar('enviarExame', { envio: envio({ icdas: { 16: { O: { s: '', a: '', r: 'RC' } } } }) }, aluno.token);
  assert.equal(r.ok, true, JSON.stringify(r));
  const l = tabela('', false)[0];
  assert.equal(l.REST_16_O, 'RC');
  assert.equal(l.ICDAS_16_O, '');
});

test('texto que parece fórmula é gravado e lido como texto', () => {
  const { s, aluno, envio, tabela } = cenario();
  const nome = '=HYPERLINK("x")';
  const r = s.chamar('enviarExame', { envio: envio({ codigoPaciente: PROVISORIO, pacienteNovo: Object.assign({}, NOVO, { nome }), examinador: '+cmd', anotador: "'a" }) }, aluno.token);
  assert.equal(r.ok, true);
  assert.equal(tabela('Pacientes').find(x => x.codigo === PROVISORIO).nome, nome);
  assert.equal(tabela('', false)[0].examinador, '+cmd');
  assert.equal(tabela('', false)[0].anotador, "'a");
  assert.equal(s.avaliar("abaSistema_('Pacientes').getRange(1,1,3,3).getValues()").flat().includes(nome), true);
  assert.equal(s.avaliar("textoSeguro_('-5')"), '-5');
  assert.equal(s.avaliar("textoSeguro_('-x')"), "'-x");
});

test('I6: o servidor cai logo depois de gravar em COLETAS; o reenvio com o mesmo idEnvio não duplica', () => {
  const { s, aluno, paciente, envio, tabela } = cenario();
  // Falha só na marcação 'gravado' (passo logo após a escrita em COLETAS); a marcação de erro passa.
  s.avaliar(`globalThis.__original = atualizarObjeto_;
    atualizarObjeto_ = function (sh, linha, parcial) {
      if (parcial.resultado === 'gravado') { atualizarObjeto_ = globalThis.__original; throw new Error('queda simulada'); }
      return globalThis.__original(sh, linha, parcial);
    };`);
  const primeira = s.chamar('enviarExame', { envio: envio() }, aluno.token);
  assert.equal(primeira.ok, false);
  assert.equal(tabela('', false).length, 1, 'a linha de COLETAS já foi escrita antes da queda');
  const segunda = s.chamar('enviarExame', { envio: envio() }, aluno.token);
  assert.equal(segunda.ok, true);
  assert.equal(segunda.dados.repetido, true);
  assert.equal(segunda.dados.codigoPaciente, paciente);
  assert.equal(tabela('', false).length, 1, 'continua uma só linha em COLETAS');
  assert.equal(tabela('Recebidos').length, 2);
});

test('I2: enviar, repetir e sincronizar não leem COLETAS inteira (só colunas necessárias)', () => {
  const { s, aluno, envio } = cenario();
  s.chamar('enviarExame', { envio: envio() }, aluno.token);
  s.chamar('enviarExame', { envio: envio({ idExame: 'EXAME2345ABD', idEnvio: 'envio-0002' }) }, aluno.token);
  s.gas.leituras.length = 0;
  s.chamar('enviarExame', { envio: envio() }, aluno.token); // repetição por idEnvio
  s.chamar('enviarExame', { envio: envio({ idEnvio: 'envio-outro-2' }) }, aluno.token); // mesmo idExame, outro envio
  s.chamar('sincronizar', {}, aluno.token);
  const coletas = s.gas.leituras.filter(l => l.aba === 'Coletas');
  assert.ok(coletas.some(l => l.linha === 2 && l.nLinhas === 2 && l.coluna === 1), 'a coluna idExame foi lida');
  // Só o cabeçalho (1 linha) pode ser largo; os dados saem em blocos estreitos de colunas vizinhas (COLETAS tem ~1500).
  assert.deepEqual(coletas.filter(l => l.nLinhas > 1 && l.nColunas > 30), [], 'nenhuma leitura de bloco largo em COLETAS');
  assert.ok(coletas.filter(l => l.linha === 2).length <= 12);
});

test('I3: o Log recebe linhas novas sem sobrescrever e a grade cresce', () => {
  const { s, tabela } = cenario();
  const antes = tabela('Log').length;
  for (let i = 0; i < 1100; i++) s.avaliar(`registrar_('U', 'teste', 'alvo${i}', '')`);
  const log = tabela('Log');
  assert.equal(log.length, antes + 1100);
  assert.equal(new Set(log.map(l => l.alvo)).size >= 1100, true);
  assert.equal(log[log.length - 1].alvo, 'alvo1099');
});
