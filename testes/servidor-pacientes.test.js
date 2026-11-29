import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarServidor } from '../tools/carregar-servidor.js';

const T0 = Date.parse('2027-03-10T12:00:00Z');

function cenario() {
  const s = carregarServidor({ agora: T0 });
  s.chamar('naoExiste', {});
  const codigo = s.avaliar("criarPrimeiroProfessor('prof@exemplo.com', 'Profa. Ana')");
  const prof = s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'p' }).dados;
  const c = s.chamar('criarUsuario', { nome: 'Beto', email: 'beto@exemplo.com', perfil: 'aluno' }, prof.token).dados;
  const aluno = s.chamar('ativarConta', { email: 'beto@exemplo.com', codigo: c.codigo, senhaDerivada: 'a' }).dados;
  return { s, prof, aluno };
}

test('professor cadastra paciente e ele aparece na sincronização do aluno', () => {
  const { s, prof, aluno } = cenario();
  const r = s.chamar('cadastrarPaciente', { paciente: { nome: 'Maria', nascimento: '2012-03-15', sexo: 'F', escola: 'E1' } }, prof.token);
  assert.equal(r.ok, true);
  assert.match(r.dados.codigo, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  const sync = s.chamar('sincronizar', {}, aluno.token);
  assert.equal(sync.ok, true);
  assert.equal(sync.dados.usuario.idUsuario, aluno.usuario.idUsuario);
  assert.equal(sync.dados.onda, '2027');
  assert.equal(typeof sync.dados.servidorEm, 'string');
  const p = sync.dados.pacientes.find(x => x.codigo === r.dados.codigo);
  assert.equal(p.nome, 'Maria');
  assert.equal(p.situacao, 'ativo');
  assert.deepEqual(Object.keys(p).sort(), ['codigo', 'escola', 'nascimento', 'nome', 'responsavel', 'sexo', 'situacao', 'telefoneResponsavel', 'turma', 'whatsapp']);
  assert.deepEqual(sync.dados.usuarios.map(u => u.nome).sort(), ['Beto', 'Profa. Ana']);
  assert.deepEqual(Object.keys(sync.dados.usuarios[0]).sort(), ['idUsuario', 'nome']);
});

test('aluno não cadastra paciente → NEGADO; dados inválidos → DADOS', () => {
  const { s, prof, aluno } = cenario();
  assert.equal(s.chamar('cadastrarPaciente', { paciente: { nome: 'X', nascimento: '2012-03-15' } }, aluno.token).codigo, 'NEGADO');
  assert.equal(s.chamar('cadastrarPaciente', { paciente: { nome: ' ', nascimento: '2012-03-15' } }, prof.token).codigo, 'DADOS');
  assert.equal(s.chamar('cadastrarPaciente', { paciente: { nome: 'X', nascimento: '2012-02-30' } }, prof.token).codigo, 'DADOS');
  assert.equal(s.chamar('cadastrarPaciente', { paciente: { nome: 'X', nascimento: '15/03/2012' } }, prof.token).codigo, 'DADOS');
  assert.equal(s.chamar('cadastrarPaciente', {}, prof.token).codigo, 'DADOS');
});

test('idadeMeses_ conta meses completos', () => {
  const { s } = cenario();
  assert.equal(s.avaliar("idadeMeses_('2012-03-15', '2026-03-14')"), 167);
  assert.equal(s.avaliar("idadeMeses_('2012-03-15', '2026-03-15')"), 168);
  assert.equal(s.avaliar("idadeMeses_('', '2026-03-15')"), '');
  assert.equal(s.avaliar("idadeMeses_('2012-03-15', 'x')"), '');
});

test('sincronizar não devolve recusados nem usuários desativados; meusExames só do usuário e atual', () => {
  const { s, prof, aluno } = cenario();
  const a = s.chamar('cadastrarPaciente', { paciente: { nome: 'A', nascimento: '2012-01-01' } }, prof.token).dados.codigo;
  const b = s.chamar('cadastrarPaciente', { paciente: { nome: 'B', nascimento: '2012-01-01' } }, prof.token).dados.codigo;
  s.avaliar(`atualizarObjeto_(abaSistema_('Pacientes'), lerTabela_(abaSistema_('Pacientes')).filter(p => p.codigo === '${b}')[0]._linha, { situacao: 'recusado' })`);
  const linha = (idExame, atual, alunoId) => ({ idExame, atual, aluno: alunoId, codigoPaciente: a, dataExame: '2027-03-01',
    recebidoEm: '2027-03-01T10:00:00Z', IPV_pct: '12.5', ISG_pct: '3', PS_media: '2.1', ICDAS_lesoes: '4', temPdf: false });
  s.avaliar(`[${JSON.stringify(linha('E1', '1', aluno.usuario.idUsuario))}, ${JSON.stringify(linha('E2', '0', aluno.usuario.idUsuario))},
    ${JSON.stringify(linha('E3', '1', 'outro'))}].forEach(o => acrescentarObjeto_(abaColetas_(), o))`);
  const sync = s.chamar('sincronizar', {}, aluno.token).dados;
  assert.deepEqual(sync.pacientes.map(p => p.codigo), [a]);
  assert.deepEqual(sync.meusExames, [{ idExame: 'E1', codigoPaciente: a, dataExame: '2027-03-01', recebidoEm: '2027-03-01T10:00:00Z',
    IPV_pct: '12.5', ISG_pct: '3', PS_media: '2.1', ICDAS_lesoes: '4', temPdf: false }]);
  s.chamar('desativarUsuario', { idUsuario: aluno.usuario.idUsuario }, prof.token);
  const sync2 = s.chamar('sincronizar', {}, prof.token).dados;
  assert.deepEqual(sync2.usuarios.map(u => u.nome), ['Profa. Ana']);
  assert.equal(s.avaliar("lerTabela_(abaSistema_('Log')).filter(l => l.acao === 'sincronizar').length"), 2);
});

test('códigos de paciente não se repetem', () => {
  const { s } = cenario();
  const codigos = new Set();
  for (let i = 0; i < 30; i++) {
    const c = s.avaliar('novoCodigoPaciente_()');
    codigos.add(c);
    s.avaliar(`acrescentarObjeto_(abaSistema_('Pacientes'), { codigo: '${c}', nome: 'n' })`);
  }
  assert.equal(codigos.size, 30);
});
