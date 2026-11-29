import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarServidor } from '../tools/carregar-servidor.js';
import { exameDeTeste } from './apoio.js';

const T0 = Date.parse('2027-03-10T12:00:00Z');

function cenario() {
  const s = carregarServidor({ agora: T0 });
  s.chamar('naoExiste', {});
  const codigo = s.avaliar("criarPrimeiroProfessor('prof@exemplo.com', 'Profa. Ana')");
  const prof = s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'p' }).dados;
  const aluno = nome => {
    const email = nome.toLowerCase() + '@exemplo.com';
    const c = s.chamar('criarUsuario', { nome, email, perfil: 'aluno' }, prof.token).dados;
    return s.chamar('ativarConta', { email, codigo: c.codigo, senhaDerivada: 'a' }).dados;
  };
  const beto = aluno('Beto');
  const carla = aluno('Carla');
  const paciente = s.chamar('cadastrarPaciente', { paciente: { nome: 'Maria Silva', nascimento: '2012-03-15', sexo: 'F' } }, prof.token).dados.codigo;
  const enviar = (quem, sobrescrever) => {
    const envio = exameDeTeste({ idUsuario: quem.usuario.idUsuario, codigoPaciente: paciente,
      sub: { ps: { '16_V_D': 3 }, nic: { '16_V_D': 4 }, ss: { '16_V_D': 1 } }, ...sobrescrever });
    const r = s.chamar('enviarExame', { envio }, quem.token);
    assert.equal(r.ok, true, JSON.stringify(r));
    return envio;
  };
  const tabela = aba => s.avaliar(`lerTabela_(abaSistema_('${aba}'))`);
  return { s, prof, beto, carla, paciente, enviar, tabela };
}

test('obterExame: autor e professor recebem o exame inteiro', () => {
  const { s, prof, beto, enviar } = cenario();
  const envio = enviar(beto, { idExame: 'EXAME2345ABC', idEnvio: 'envio-0001' });
  for (const quem of [beto, prof]) {
    const r = s.chamar('obterExame', { idExame: 'EXAME2345ABC' }, quem.token);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.dados.exame.sub, envio.sub);
    assert.equal(r.dados.exame.examinador, 'Examinador Um');
    assert.equal(r.dados.nomePaciente, 'Maria Silva');
    assert.equal(r.dados.temPdf, false);
  }
});

test('obterExame: outro aluno é negado; inexistente; sem token', () => {
  const { s, beto, carla, enviar } = cenario();
  enviar(beto, { idExame: 'EXAME2345ABC', idEnvio: 'envio-0001' });
  assert.equal(s.chamar('obterExame', { idExame: 'EXAME2345ABC' }, carla.token).codigo, 'NEGADO');
  assert.equal(s.chamar('obterExame', { idExame: 'NAOEXISTE234' }, beto.token).codigo, 'NAO_ENCONTRADO');
  assert.equal(s.chamar('obterExame', {}, beto.token).codigo, 'NAO_ENCONTRADO');
  assert.equal(s.chamar('obterExame', { idExame: 'EXAME2345ABC' }).codigo, 'SESSAO');
});

test('obterExame registra no Log sem o nome do paciente', () => {
  const { s, beto, enviar, tabela } = cenario();
  enviar(beto, { idExame: 'EXAME2345ABC', idEnvio: 'envio-0001' });
  s.chamar('obterExame', { idExame: 'EXAME2345ABC' }, beto.token);
  const ultima = tabela('Log').pop();
  assert.equal(ultima.acao, 'abrir exame');
  assert.equal(ultima.alvo, 'EXAME2345ABC');
  assert.ok(!JSON.stringify(tabela('Log')).includes('Maria'));
});

test('obterExame: paciente apagado da planilha abre sem nome', () => {
  const { s, beto, enviar } = cenario();
  enviar(beto, { idExame: 'EXAME2345ABC', idEnvio: 'envio-0001' });
  s.avaliar("abaSistema_('Pacientes').deleteRow(2)");
  const r = s.chamar('obterExame', { idExame: 'EXAME2345ABC' }, beto.token);
  assert.equal(r.ok, true);
  assert.equal(r.dados.nomePaciente, '');
});

test('listarExames: professor vê todos os atuais, com nomes; aluno é negado', () => {
  const { s, prof, beto, carla, enviar } = cenario();
  enviar(beto, { idExame: 'EXAMEAAA2345', idEnvio: 'envio-0001' });
  enviar(carla, { idExame: 'EXAMEBBB2345', idEnvio: 'envio-0002' });
  enviar(carla, { idExame: 'EXAMECCC2345', idEnvio: 'envio-0003' });
  s.avaliar("(function(){ const l = linhaDeColetas_('EXAMECCC2345'); atualizarObjeto_(abaColetas_(), l._linha, { atual: 0 }); })()");
  const r = s.chamar('listarExames', {}, prof.token);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.dados.map(e => [e.idExame, e.nomeAluno, e.nomePaciente, e.temPdf]),
    [['EXAMEAAA2345', 'Beto', 'Maria Silva', false], ['EXAMEBBB2345', 'Carla', 'Maria Silva', false]]);
  assert.equal(r.dados[0].dataExame, '2026-11-28');
  assert.equal(r.dados[0].onda, '1');
  assert.equal(s.chamar('listarExames', {}, beto.token).codigo, 'NEGADO');
});

test('sincronizar devolve temPdf por exame', () => {
  const { s, beto, enviar } = cenario();
  enviar(beto, { idExame: 'EXAME2345ABC', idEnvio: 'envio-0001' });
  const pdfs = () => s.chamar('sincronizar', {}, beto.token).dados.meusExames.map(e => e.temPdf);
  assert.deepEqual(pdfs(), [false]);
  s.avaliar("acrescentarObjeto_(abaSistema_('Fichas'), { idExame: 'EXAME2345ABC' })");
  assert.deepEqual(pdfs(), [true]);
});

test('planilha antiga sem a aba Fichas: a aba é criada e o resto não muda', () => {
  const { s, beto, enviar } = cenario();
  enviar(beto, { idExame: 'EXAME2345ABC', idEnvio: 'envio-0001' });
  const sistema = Object.values(s.gas.banco().planilhas).find(p => p.nome.includes('Sistema'));
  delete sistema.abas.Fichas; delete sistema.grade.Fichas;
  sistema.ordem = sistema.ordem.filter(n => n !== 'Fichas');
  const antes = JSON.stringify(sistema.abas.Pacientes);
  const r = s.chamar('sincronizar', {}, beto.token);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(sistema.abas.Fichas[0], ['idExame', 'codigoPaciente', 'onda', 'idArquivo', 'link', 'idUsuario', 'recebidoEm']);
  assert.equal(JSON.stringify(sistema.abas.Pacientes), antes);
  assert.equal(sistema.ordem.filter(n => n === 'Fichas').length, 1);
});

test('aba essencial renomeada não é recriada vazia: o servidor falha sem responder errado', () => {
  const { s, beto, paciente } = cenario();
  s.avaliar("abaSistema_('Pacientes').setName('Pacientes antigo')");
  const r = s.chamar('enviarExame', { envio: exameDeTeste({ idUsuario: beto.usuario.idUsuario, codigoPaciente: paciente }) }, beto.token);
  assert.equal(r.codigo, 'INTERNO');
  assert.equal(r.definitivo, false);
  const sistema = Object.values(s.gas.banco().planilhas).find(p => p.nome.includes('Sistema'));
  assert.ok(!sistema.ordem.includes('Pacientes'));
});

test('a trava só é solta depois de as gravações irem para a planilha', () => {
  const { s } = cenario();
  s.avaliar(`(function () {
    globalThis.__ordem = [];
    SpreadsheetApp.flush = function () { __ordem.push('flush'); };
    const l = LockService.getScriptLock;
    LockService.getScriptLock = function () { const t = l(); return { waitLock: t.waitLock, releaseLock: function () { __ordem.push('solta'); t.releaseLock(); } }; };
    comTrava_(function () {});
  })()`);
  assert.equal(s.avaliar("__ordem.join(' ')"), 'flush solta');
});
