import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarServidor } from '../tools/carregar-servidor.js';
import { colunasColetas } from '../app/js/tabulacao.js';

test('doGet responde o serviço', () => {
  const { ctx } = carregarServidor();
  assert.deepEqual(JSON.parse(ctx.doGet().getContent()), { ok: true, servico: 'coorte' });
});

test('ação desconhecida é erro de dados, mesmo sem token', () => {
  const { chamar } = carregarServidor();
  const r = chamar('naoExiste', {});
  assert.equal(r.ok, false);
  assert.equal(r.codigo, 'DADOS');
  assert.equal(r.definitivo, true);
});

test('pedido que não é JSON é erro de dados', () => {
  const { ctx } = carregarServidor();
  const r = JSON.parse(ctx.doPost({ postData: { contents: 'lixo' } }).getContent());
  assert.equal(r.codigo, 'DADOS');
});

test('ação protegida sem sessão devolve SESSAO não definitivo', () => {
  const s = carregarServidor();
  s.avaliar("acoes_ = () => ({ protegida: { fn: () => 'x' } })");
  const r = s.chamar('protegida', {});
  assert.equal(r.codigo, 'SESSAO');
  assert.equal(r.definitivo, false);
});

test('ação pública roda e devolve dados', () => {
  const s = carregarServidor();
  s.avaliar("acoes_ = () => ({ eco: { publica: true, fn: d => ({ volta: d.x }) } })");
  assert.deepEqual(s.chamar('eco', { x: 7 }), { ok: true, dados: { volta: 7 } });
});

test('perfil professor é exigido quando a ação pede', () => {
  const s = carregarServidor();
  s.avaliar("usuarioDoToken_ = (t) => ({ idUsuario: 'U1', perfil: t });");
  s.avaliar("acoes_ = () => ({ so: { perfil: 'professor', fn: (d, u) => u.idUsuario } })");
  assert.equal(s.chamar('so', {}, 'aluno').codigo, 'NEGADO');
  assert.deepEqual(s.chamar('so', {}, 'professor'), { ok: true, dados: 'U1' });
});

test('erro inesperado vira INTERNO e fica no Log', () => {
  const s = carregarServidor();
  s.avaliar("acoes_ = () => ({ quebra: { publica: true, fn: () => { throw new Error('bum'); } } })");
  const r = s.chamar('quebra', {});
  assert.equal(r.codigo, 'INTERNO');
  assert.equal(r.definitivo, false);
  const log = s.gas.lerAba('Sistema', 'Log');
  assert.equal(log.length, 1);
  assert.equal(log[0].detalhe, 'bum');
});

test('a primeira chamada cria as duas planilhas com todas as abas', () => {
  const s = carregarServidor();
  assert.equal(s.gas.planilhas().length, 0);
  s.chamar('naoExiste', {});
  const ps = s.gas.planilhas();
  assert.equal(ps.length, 2);
  const sistema = ps.find(p => p.nome === 'Coorte · Sistema');
  const coletas = ps.find(p => p.nome === 'Coorte · Coletas');
  assert.deepEqual(sistema.abas,
    ['Usuarios', 'Pacientes', 'Agendamentos', 'Ondas', 'Questionario', 'Sessoes', 'Log', 'Recebidos', 'Fichas']);
  assert.deepEqual(coletas.abas, ['Coletas']);
  // não recria na segunda vez
  s.chamar('naoExiste', {});
  assert.equal(s.gas.planilhas().length, 2);
});

test('Ondas nasce com o ano corrente ativo; COLETAS tem 1488 colunas', () => {
  const s = carregarServidor({ agora: new Date('2027-03-10T12:00:00Z') });
  s.chamar('naoExiste', {});
  const ondas = s.gas.lerAba('Sistema', 'Ondas');
  assert.deepEqual(ondas, [{ onda: '2027', inicio: '2027-01-01', fim: '2027-12-31', ativa: '1' }]);
  const cab = s.avaliar('abaColetas_().getRange(1, 1, 1, abaColetas_().getLastColumn()).getValues()[0]');
  assert.equal(cab.length, 1488);
  assert.deepEqual([...cab], colunasColetas());
});

test('Usuarios e Pacientes têm as colunas combinadas', () => {
  const s = carregarServidor();
  const cab = nome => [...s.avaliar(`CABECALHOS.${nome}`)];
  assert.deepEqual(cab('Usuarios'),
    ['idUsuario', 'nome', 'email', 'perfil', 'ativo', 'desativadoEm', 'hash', 'sal', 'codigoHash', 'codigoExpira', 'criadoEm']);
  assert.ok(['situacao', 'criadoPor', 'criadoEm'].every(c => cab('Pacientes').includes(c)));
  assert.deepEqual(cab('Recebidos'), ['recebidoEm', 'idEnvio', 'idUsuario', 'json', 'resultado']);
});

test('acrescentar, ler, atualizar e garantir colunas', () => {
  const s = carregarServidor();
  s.avaliar(`
    var sh = abaSistema_('Pacientes');
    acrescentarObjeto_(sh, { codigo: '0123-ABCD', nome: 'Ana', extra: 'ignorado' });
    acrescentarObjeto_(sh, { codigo: 'ZZZZ-2222', nome: 'Beto' });
    atualizarObjeto_(sh, 2, { nome: 'Ana Maria', situacao: 'ativo' });
    garantirColunas_(sh, ['situacao', 'nova']);
  `);
  const linhas = s.avaliar('lerTabela_(abaSistema_("Pacientes"))');
  assert.equal(linhas.length, 2);
  assert.equal(linhas[0].codigo, '0123-ABCD');
  assert.equal(linhas[0].nome, 'Ana Maria');
  assert.equal(linhas[0].situacao, 'ativo');
  assert.equal(linhas[0].nova, '');
  assert.equal(linhas[0]._linha, 2);
  assert.equal(linhas[1].nome, 'Beto');
  assert.equal(s.avaliar('cabecalhoDe_(abaSistema_("Pacientes"))').filter(c => c === 'situacao').length, 1);
});

test('relógio simulado: new Date() e Date.now() seguem o "agora"', () => {
  const s = carregarServidor({ agora: new Date('2026-12-01T00:00:00Z') });
  assert.equal(s.avaliar('new Date().toISOString()'), '2026-12-01T00:00:00.000Z');
  assert.equal(s.avaliar('Date.now()'), Date.parse('2026-12-01T00:00:00Z'));
  assert.equal(s.avaliar('new Date("2020-01-01").getUTCFullYear()'), 2020);
  s.relogio.definir(Date.parse('2026-12-09T00:00:00Z'));
  assert.equal(s.avaliar('new Date().toISOString()'), '2026-12-09T00:00:00.000Z');
});

test('Utilities e MailApp falsos', () => {
  const s = carregarServidor();
  const hex = s.avaliar(`Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'abc')
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('')`);
  assert.equal(hex, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(s.avaliar("Utilities.base64Encode('oi')"), 'b2k=');
  assert.equal(s.avaliar('Utilities.getUuid()').length, 36);
  s.avaliar("MailApp.sendEmail({ to: 'a@b.c', subject: 'S', body: 'B' })");
  assert.equal(s.gas.emails[0].to, 'a@b.c');
});

test('grade da planilha: escrever fora dela falha no fake, e o servidor faz a aba crescer', () => {
  const s = carregarServidor();
  s.chamar('naoExiste', {});
  // o fake imita o Google: aba nova tem 1000 x 26
  assert.throws(() => s.avaliar("abaSistema_('Log').getRange(1001, 1, 1, 1)"), /outside the dimensions/);
  assert.throws(() => s.avaliar("abaSistema_('Log').getRange(1, 27, 1, 1)"), /outside the dimensions/);
  // cabeçalho de 1488 colunas numa aba nova
  assert.equal(s.avaliar('abaColetas_().getMaxColumns()') >= 1488, true);
  assert.equal(s.avaliar('abaColetas_().getLastColumn()'), 1488);
  // a linha 1001 (além das 1000 iniciais) é gravada
  s.avaliar("var sh = abaSistema_('Log'); for (var i = 0; i < 1001; i++) acrescentarObjeto_(sh, { acao: 'a' + i });");
  assert.equal(s.avaliar('abaSistema_("Log").getLastRow()'), 1002);
  assert.equal(s.gas.lerAba('Sistema', 'Log')[1000].acao, 'a1000');
  // garantirColunas_ além das 26 colunas
  s.avaliar("garantirColunas_(abaSistema_('Log'), Array.from({ length: 30 }, (_, i) => 'c' + i))");
  assert.equal(s.avaliar('abaSistema_("Log").getLastColumn()'), 35);
});
