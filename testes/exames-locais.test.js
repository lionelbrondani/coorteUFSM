import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { montarRede, limparBanco } from './apoio-rede.js';
import { adicionarAFila, itensDaFila, sincronizar } from '../app/js/fila.js';
import { obter, gravar } from '../app/js/db.js';
import { guardarExame, exameGuardado, apagarExamesGuardados, carregarExame } from '../app/js/exames-locais.js';
import { fichaHtml } from '../app/js/telas/ficha-html.js';
import { dentesPadrao } from '../app/js/esquema.js';

beforeEach(limparBanco);

test('exame confirmado sai da fila e fica guardado com o nome do paciente', async () => {
  const { A, enviar } = await montarRede();
  const e = await enviar(A);
  const g = await exameGuardado(A.email, e.idExame);
  assert.deepEqual(g.exame.sub, e.sub);
  assert.equal(g.nome, 'Maria Silva');
});

test('paciente provisório: o nome guardado é o digitado no exame', async () => {
  const { A, enviar } = await montarRede();
  const e = await enviar(A, { codigoPaciente: 'P-2345-ABCD', pacienteNovo: { nome: 'João Novo', nascimento: '2013-01-02' } });
  assert.equal((await exameGuardado(A.email, e.idExame)).nome, 'João Novo');
});

test('se a cópia local não puder ser gravada, a fila esvazia mesmo assim', async () => {
  const { A, exame } = await montarRede();
  const original = globalThis.IDBObjectStore.prototype.put;
  globalThis.IDBObjectStore.prototype.put = function (v) {
    if (v && typeof v.chave === 'string' && v.chave.startsWith('exame:')) throw new DOMException('cheio', 'QuotaExceededError');
    return original.call(this, v);
  };
  try {
    const e = exame(A);
    await adicionarAFila(e);
    await sincronizar(A);
    assert.equal((await itensDaFila(A.email)).length, 0);
    assert.equal(await exameGuardado(A.email, e.idExame), null);
  } finally {
    globalThis.IDBObjectStore.prototype.put = original;
  }
});

test('uma conta não lê a cópia da outra; apagar só as de uma conta', async () => {
  await guardarExame('a@x.com', { idExame: 'E1' }, 'Ana');
  await guardarExame('b@x.com', { idExame: 'E2' }, 'Beto');
  assert.equal(await exameGuardado('b@x.com', 'E1'), null);
  await apagarExamesGuardados('a@x.com');
  assert.equal(await exameGuardado('a@x.com', 'E1'), null);
  assert.ok(await exameGuardado('b@x.com', 'E2'));
});

test('conta desativada: as cópias dela somem', async () => {
  const { s, prof, A, B, enviar } = await montarRede();
  const ea = await enviar(A);
  const eb = await enviar(B);
  s.chamar('desativarUsuario', { idUsuario: A.idUsuario }, prof.token);
  await sincronizar(A);
  assert.equal(await exameGuardado(A.email, ea.idExame), null);
  assert.ok(await exameGuardado(B.email, eb.idExame));
});

test('exame enviado com cópia abre do aparelho sem esperar o servidor', async () => {
  const { A, enviar } = await montarRede();
  const e = await enviar(A);
  const fetchReal = globalThis.fetch;
  globalThis.fetch = (url, opts) => (JSON.parse(opts.body).acao === 'obterExame' ? new Promise(() => {}) : fetchReal(url, opts));
  try {
    const r = await carregarExame(A, e.idExame);
    assert.equal(r.origem, 'aparelho');
    assert.equal(r.nome, 'Maria Silva');
    assert.equal(r.exame.idExame, e.idExame);
  } finally {
    globalThis.fetch = fetchReal;
  }
});

test('cópia aberta se atualiza em segundo plano com a correção feita na COLETAS', async () => {
  const { s, A, enviar } = await montarRede();
  const e = await enviar(A);
  s.avaliar(`(function(){ const l = linhaDeColetas_('${e.idExame}'); atualizarObjeto_(abaColetas_(), l._linha, { PS_16_V_D: 7 }); })()`);
  const r = await carregarExame(A, e.idExame);
  assert.equal(r.origem, 'aparelho');
  assert.equal(r.exame.sub.ps['16_V_D'], 3);
  const novo = await r.atualizacao;
  assert.equal(novo.origem, 'servidor');
  assert.equal(novo.exame.sub.ps['16_V_D'], 7);
  assert.equal(novo.nome, 'Maria Silva');
  assert.equal((await exameGuardado(A.email, e.idExame)).exame.sub.ps['16_V_D'], 7);
});

test('exame sem correção: a ficha do servidor é igual à da cópia (nada de "Ficha atualizada" à toa)', async () => {
  const { A, enviar } = await montarRede();
  const e = await enviar(A, {
    codigoPaciente: 'P-2345-ABCD', pacienteNovo: { nome: 'João Novo', nascimento: '2013-01-02' },
    dentes: { ...dentesPadrao(), 17: 'a', 15: 'd', 26: 'x' },
    supra: { ipv: { '16_V_D': 1 }, isg: { '16_V_V': 1 }, frp: { '16_V_M': 1 } },
    sub: { ps: { '16_V_D': 3, '16_V_M': 2 }, nic: { '16_V_D': 4, '16_V_M': 1 }, ss: { '16_V_D': 1 } },
    icdas: { 16: { O: { s: '2', a: '', r: '' } } },
  });
  const r = await carregarExame(A, e.idExame);
  const novo = await r.atualizacao;
  assert.ok(novo, 'o servidor respondeu');
  assert.equal(fichaHtml(novo.exame, { nome: novo.nome }), fichaHtml(r.exame, { nome: r.nome }));
});

test('atualização em segundo plano sem rede ou com servidor antigo dá null e mantém a cópia', async () => {
  const { rede, A, enviar } = await montarRede();
  const e = await enviar(A);
  rede.cai = true;
  assert.equal(await (await carregarExame(A, e.idExame)).atualizacao, null);
  rede.cai = false;
  rede.alterar = (acao, r) => (acao === 'obterExame' ? { ok: false, codigo: 'DADOS', mensagem: 'Ação desconhecida.', definitivo: true } : r);
  assert.equal(await (await carregarExame(A, e.idExame)).atualizacao, null);
  assert.equal((await exameGuardado(A.email, e.idExame)).exame.sub.ps['16_V_D'], 3);
});

test('exame enviado sem cópia busca no servidor e guarda', async () => {
  const { s, A, enviar } = await montarRede();
  const e = await enviar(A);
  await apagarExamesGuardados(A.email);
  s.avaliar(`(function(){ const l = linhaDeColetas_('${e.idExame}'); atualizarObjeto_(abaColetas_(), l._linha, { PS_16_V_D: 7 }); })()`);
  const r = await carregarExame(A, e.idExame);
  assert.equal(r.origem, 'servidor');
  assert.equal(r.exame.sub.ps['16_V_D'], 7);
  assert.equal(r.nome, 'Maria Silva');
  assert.equal((await exameGuardado(A.email, e.idExame)).exame.sub.ps['16_V_D'], 7);
});

test('carregarExame sem rede: com cópia abre do aparelho; sem cópia, SEM_COPIA', async () => {
  const { rede, A, enviar } = await montarRede();
  const e = await enviar(A);
  rede.cai = true;
  const r = await carregarExame(A, e.idExame);
  assert.equal(r.origem, 'aparelho');
  assert.equal(r.nome, 'Maria Silva');
  await assert.rejects(carregarExame(A, 'OUTRO2345678'), { message: 'SEM_COPIA' });
});

test('carregarExame com servidor antigo (ação desconhecida) usa a cópia', async () => {
  const { rede, A, enviar } = await montarRede();
  const e = await enviar(A);
  rede.alterar = (acao, r) => (acao === 'obterExame' ? { ok: false, codigo: 'DADOS', mensagem: 'Ação desconhecida.', definitivo: true } : r);
  assert.equal((await carregarExame(A, e.idExame)).origem, 'aparelho');
});

test('carregarExame: negado pelo servidor não cai na cópia', async () => {
  const { A, B, enviar } = await montarRede();
  const e = await enviar(A);
  await assert.rejects(carregarExame(B, e.idExame), { codigo: 'NEGADO' });
});

test('guardar: false não grava cópia', async () => {
  const { prof, rede, A, enviar } = await montarRede();
  const e = await enviar(A);
  const conta = { email: 'prof@exemplo.com', idUsuario: prof.usuario.idUsuario, token: prof.token, perfil: 'professor' };
  await carregarExame(conta, e.idExame, { guardar: false });
  assert.equal(await exameGuardado(conta.email, e.idExame), null);
  rede.cai = true;
  await assert.rejects(carregarExame(conta, e.idExame, { guardar: false }), { message: 'SEM_COPIA' });
});

test('exame na fila ou em andamento abre sem rede', async () => {
  const { rede, A, exame } = await montarRede();
  const naFila = exame(A, { codigoPaciente: 'P-2345-ABCD', pacienteNovo: { nome: 'João Novo', nascimento: '2013-01-02' } });
  const rascunho = exame(A);
  await adicionarAFila(naFila);
  await gravar('rascunhos', rascunho);
  rede.cai = true;
  const r = await carregarExame(A, naFila.idExame);
  assert.equal(r.nome, 'João Novo');
  assert.equal(r.origem, 'aparelho');
  assert.equal((await carregarExame(A, rascunho.idExame)).exame.idExame, rascunho.idExame);
  assert.ok(await obter('rascunhos', rascunho.idExame));
});

test('exame já enviado: rascunho que sobrou não vence o servidor nem a cópia', async () => {
  const { rede, A, enviar } = await montarRede();
  const e = await enviar(A);
  await sincronizar(A);
  await gravar('rascunhos', { ...e, sub: { ps: { '16_V_D': 9 }, nic: {}, ss: {} } });
  assert.equal((await carregarExame(A, e.idExame)).exame.sub.ps['16_V_D'], 3);
  rede.cai = true;
  assert.equal((await carregarExame(A, e.idExame)).exame.sub.ps['16_V_D'], 3);
});

test('a remoção da fila vem antes da cópia local', async () => {
  const { A, exame } = await montarRede();
  const e = exame(A);
  await adicionarAFila(e);
  const original = globalThis.IDBObjectStore.prototype.put;
  let naFila = null;
  globalThis.IDBObjectStore.prototype.put = function (v) {
    if (v && typeof v.chave === 'string' && v.chave.startsWith('exame:')) {
      const r = original.call(this, v);
      naFila = itensDaFila(A.email).then(l => l.length);
      return r;
    }
    return original.call(this, v);
  };
  try { await sincronizar(A); assert.equal(await naFila, 0); } finally { globalThis.IDBObjectStore.prototype.put = original; }
});
