import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarServidor } from '../tools/carregar-servidor.js';

const DIA = 24 * 3600 * 1000;
const T0 = Date.parse('2027-03-10T12:00:00Z');

function novo() {
  const s = carregarServidor({ agora: T0 });
  s.chamar('naoExiste', {}); // cria as planilhas
  return s;
}

function primeiroProfessor(s, email = 'prof@exemplo.com') {
  const codigo = s.avaliar(`criarPrimeiroProfessor(${JSON.stringify(email)}, 'Profa. Ana')`);
  const r = s.chamar('ativarConta', { email, codigo, senhaDerivada: 'segredo-derivado' });
  assert.equal(r.ok, true);
  return { codigo, token: r.dados.token };
}

test('primeiro professor ativa a conta e entra com a mesma senha derivada', () => {
  const s = novo();
  const codigo = s.avaliar("criarPrimeiroProfessor(' Prof@Exemplo.com ', 'Profa. Ana')");
  assert.match(codigo, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
  const a = s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo: codigo.toLowerCase(), senhaDerivada: 'abc' });
  assert.equal(a.ok, true);
  assert.equal(a.dados.usuario.perfil, 'professor');
  assert.equal(a.dados.usuario.email, 'prof@exemplo.com');
  assert.equal(a.dados.token.length, 64);
  const l = s.chamar('login', { email: 'PROF@exemplo.com', senhaDerivada: 'abc' });
  assert.equal(l.ok, true);
  assert.equal(l.dados.usuario.idUsuario, a.dados.usuario.idUsuario);
  assert.notEqual(l.dados.token, a.dados.token);
});

test('criarPrimeiroProfessor falha se já existe professor', () => {
  const s = novo();
  primeiroProfessor(s);
  assert.throws(() => s.avaliar("criarPrimeiroProfessor('outro@x.com', 'Outro')"));
});

test('senha errada e e-mail inexistente dão a mesma mensagem NEGADO', () => {
  const s = novo();
  primeiroProfessor(s);
  const a = s.chamar('login', { email: 'prof@exemplo.com', senhaDerivada: 'errada' });
  const b = s.chamar('login', { email: 'ninguem@exemplo.com', senhaDerivada: 'x' });
  assert.equal(a.codigo, 'NEGADO');
  assert.equal(a.mensagem, 'E-mail ou senha incorretos.');
  assert.deepEqual(a, b);
});

test('código usado duas vezes → CODIGO', () => {
  const s = novo();
  const { codigo } = primeiroProfessor(s);
  const r = s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'outra' });
  assert.equal(r.codigo, 'CODIGO');
  assert.equal(s.chamar('login', { email: 'prof@exemplo.com', senhaDerivada: 'segredo-derivado' }).ok, true);
});

test('código errado → CODIGO; código vencido (+8 dias) → CODIGO', () => {
  const s = novo();
  const codigo = s.avaliar("criarPrimeiroProfessor('prof@exemplo.com', 'Ana')");
  assert.equal(s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo: 'AAAAAAAA', senhaDerivada: 'x' }).codigo, 'CODIGO');
  s.relogio.definir(T0 + 8 * DIA);
  const r = s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'x' });
  assert.equal(r.codigo, 'CODIGO');
  s.relogio.definir(T0 + 6 * DIA);
  assert.equal(s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'x' }).ok, true);
});

test('aluno chamando criarUsuario → NEGADO; professor cria e o e-mail leva o código', () => {
  const s = novo();
  const { token } = primeiroProfessor(s);
  s.avaliar("PropertiesService.getScriptProperties().setProperty('URL_APP', 'https://app.exemplo/coorte')");
  const c = s.chamar('criarUsuario', { nome: 'Beto', email: 'Beto@Exemplo.com', perfil: 'aluno' }, token);
  assert.equal(c.ok, true);
  assert.equal(c.dados.usuario.email, 'beto@exemplo.com');
  assert.equal(s.gas.emails.length, 1);
  assert.equal(s.gas.emails[0].to, 'beto@exemplo.com');
  assert.ok(s.gas.emails[0].body.includes(c.dados.codigo));
  assert.ok(s.gas.emails[0].body.includes('https://app.exemplo/coorte'));
  assert.equal(s.chamar('criarUsuario', { nome: 'Beto', email: 'beto@exemplo.com', perfil: 'aluno' }, token).codigo, 'DADOS');

  const a = s.chamar('ativarConta', { email: 'beto@exemplo.com', codigo: c.dados.codigo, senhaDerivada: 'pw' });
  assert.equal(a.dados.usuario.perfil, 'aluno');
  const r = s.chamar('criarUsuario', { nome: 'X', email: 'x@exemplo.com', perfil: 'aluno' }, a.dados.token);
  assert.equal(r.codigo, 'NEGADO');
});

test('novoCodigo reenvia o e-mail e permite redefinir a senha', () => {
  const s = novo();
  const { token } = primeiroProfessor(s);
  const c = s.chamar('criarUsuario', { nome: 'Beto', email: 'beto@exemplo.com', perfil: 'aluno' }, token);
  const n = s.chamar('novoCodigo', { idUsuario: c.dados.usuario.idUsuario }, token);
  assert.equal(n.ok, true);
  assert.equal(s.gas.emails.length, 2);
  assert.ok(s.gas.emails[1].body.includes(n.dados.codigo));
  assert.equal(s.chamar('ativarConta', { email: 'beto@exemplo.com', codigo: c.dados.codigo, senhaDerivada: 'a' }).codigo, 'CODIGO');
  assert.equal(s.chamar('ativarConta', { email: 'beto@exemplo.com', codigo: n.dados.codigo, senhaDerivada: 'a' }).ok, true);
});

test('token vencido (+31 dias sem uso) → SESSAO; uso renova a sessão', () => {
  const s = novo();
  const { token } = primeiroProfessor(s);
  s.relogio.definir(T0 + 20 * DIA);
  assert.equal(s.chamar('listarUsuarios', {}, token).ok, true);
  s.relogio.definir(T0 + 40 * DIA); // 20 dias depois do último uso
  assert.equal(s.chamar('listarUsuarios', {}, token).ok, true);
  s.relogio.definir(T0 + 71 * DIA);
  const r = s.chamar('listarUsuarios', {}, token);
  assert.equal(r.codigo, 'SESSAO');
  assert.equal(r.definitivo, false);
  assert.equal(s.chamar('listarUsuarios', {}, 'token-que-nao-existe').codigo, 'SESSAO');
  assert.equal(s.chamar('listarUsuarios', {}, undefined).codigo, 'SESSAO');
});

test('desativado: DESATIVADO, exceto usuarioDoToken_ para enviarExame; login também nega', () => {
  const s = novo();
  const { token } = primeiroProfessor(s);
  const c = s.chamar('criarUsuario', { nome: 'Bia', email: 'bia@exemplo.com', perfil: 'professor' }, token);
  const b = s.chamar('ativarConta', { email: 'bia@exemplo.com', codigo: c.dados.codigo, senhaDerivada: 'pw' });
  assert.equal(s.chamar('listarUsuarios', {}, b.dados.token).ok, true);
  assert.deepEqual(s.chamar('desativarUsuario', { idUsuario: c.dados.usuario.idUsuario }, token), { ok: true, dados: { ok: true } });
  assert.equal(s.chamar('listarUsuarios', {}, b.dados.token).codigo, 'DESATIVADO');
  const u = s.avaliar(`usuarioDoToken_(${JSON.stringify(b.dados.token)}, 'enviarExame')`);
  assert.equal(u.idUsuario, c.dados.usuario.idUsuario);
  assert.equal(s.chamar('login', { email: 'bia@exemplo.com', senhaDerivada: 'pw' }).codigo, 'DESATIVADO');
  const lista = s.chamar('listarUsuarios', {}, token).dados;
  assert.equal(lista.find(x => x.email === 'bia@exemplo.com').ativo, false);
  assert.equal(lista.find(x => x.email === 'prof@exemplo.com').ativo, true);
  assert.ok(s.gas.lerAba('Sistema', 'Usuarios').find(x => x.email === 'bia@exemplo.com').desativadoEm);
});

test('a aba Usuarios e a lista não guardam senha nem código em texto', () => {
  const s = novo();
  const { codigo, token } = primeiroProfessor(s);
  const brutas = JSON.stringify(s.gas.lerAba('Sistema', 'Usuarios')) + JSON.stringify(s.gas.lerAba('Sistema', 'Sessoes'));
  assert.ok(!brutas.includes('segredo-derivado'));
  assert.ok(!brutas.includes(codigo));
  assert.ok(!brutas.includes(token));
  const lista = s.chamar('listarUsuarios', {}, token).dados;
  assert.equal(lista.length, 1);
  for (const k of ['hash', 'sal', 'codigoHash', 'codigoExpira']) assert.ok(!(k in lista[0]));
  const u = s.gas.lerAba('Sistema', 'Usuarios')[0];
  assert.equal(u.sal.length, 32);
  assert.equal(u.hash, s.avaliar(`hashServidor_('segredo-derivado', ${JSON.stringify(u.sal)})`));
  assert.equal(u.codigoHash, '');
});

test('ativarConta de usuário desativado com código pendente → DESATIVADO', () => {
  const s = novo();
  const { token } = primeiroProfessor(s);
  const c = s.chamar('criarUsuario', { nome: 'Bia', email: 'bia@exemplo.com', perfil: 'aluno' }, token);
  s.chamar('desativarUsuario', { idUsuario: c.dados.usuario.idUsuario }, token);
  const r = s.chamar('ativarConta', { email: 'bia@exemplo.com', codigo: c.dados.codigo, senhaDerivada: 'pw' });
  assert.equal(r.codigo, 'DESATIVADO');
});

test('expiraEm vazio na sessão é tratado como vencido (SESSAO)', () => {
  const s = novo();
  const { token } = primeiroProfessor(s);
  s.avaliar("atualizarObjeto_(abaSistema_('Sessoes'), 2, { expiraEm: '' })");
  assert.equal(s.chamar('listarUsuarios', {}, token).codigo, 'SESSAO');
});

test('codigoExpira vazio é tratado como vencido (CODIGO)', () => {
  const s = novo();
  const codigo = s.avaliar("criarPrimeiroProfessor('prof@exemplo.com', 'Ana')");
  s.avaliar("atualizarObjeto_(abaSistema_('Usuarios'), 2, { codigoExpira: '' })");
  assert.equal(s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'x' }).codigo, 'CODIGO');
});
