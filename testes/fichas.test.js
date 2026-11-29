import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { montarRede, limparBanco } from './apoio-rede.js';
import { dadosSincronizados, sincronizar, itensDaFila, adicionarAFila } from '../app/js/fila.js';
import { obter, gravar } from '../app/js/db.js';
import { enviarFichasPendentes, base64De, esquecerEsperas } from '../app/js/fichas.js';

beforeEach(async () => { await limparBanco(); esquecerEsperas(); });
const MIN = 60000;
const gerar = async (exame, nome) => new TextEncoder().encode(`%PDF-1.7 ${exame.idExame} ${nome}`);

test('base64De cobre bytes altos e arquivos grandes', () => {
  const bytes = Uint8Array.from({ length: 200000 }, (_, i) => i % 256);
  assert.equal(base64De(bytes), Buffer.from(bytes).toString('base64'));
});

test('5 exames sem PDF: 3 por vez, depois 2, depois nenhuma chamada', async () => {
  const { s, rede, A, enviar } = await montarRede();
  for (let i = 0; i < 5; i++) await enviar(A);
  assert.deepEqual(await enviarFichasPendentes(A, { gerar }), { enviadas: 3, falhas: 0 });
  assert.equal((await dadosSincronizados(A.email)).meusExames.filter(e => e.temPdf).length, 3);
  assert.deepEqual(await enviarFichasPendentes(A, { gerar }), { enviadas: 2, falhas: 0 });
  assert.equal(s.gas.arquivos().length, 5);
  assert.match(s.gas.arquivos()[0].bytes.toString(), /Maria Silva/);
  rede.chamadas.length = 0;
  assert.deepEqual(await enviarFichasPendentes(A, { gerar }), { enviadas: 0, falhas: 0 });
  assert.deepEqual(rede.chamadas, []);
});

test('rede cai no envio do PDF: tenta na próxima, um só arquivo', async () => {
  const { s, rede, A, enviar } = await montarRede();
  await enviar(A);
  rede.falharEm = acao => acao === 'salvarFichaPdf';
  assert.deepEqual(await enviarFichasPendentes(A, { gerar }), { enviadas: 0, falhas: 1 });
  rede.falharEm = null;
  assert.deepEqual(await enviarFichasPendentes(A, { gerar, agora: Date.now() + 2 * MIN }), { enviadas: 1, falhas: 0 });
  assert.equal(s.gas.arquivos().length, 1);
});

test('a resposta se perde depois de o servidor gravar: o reenvio não duplica', async () => {
  const { s, rede, A, enviar } = await montarRede();
  await enviar(A);
  rede.alterar = (acao, r) => { if (acao === 'salvarFichaPdf') throw new TypeError('caiu'); return r; };
  assert.equal((await enviarFichasPendentes(A, { gerar })).falhas, 1);
  rede.alterar = null;
  assert.equal((await enviarFichasPendentes(A, { gerar, agora: Date.now() + 2 * MIN })).enviadas, 1);
  assert.equal(s.gas.arquivos().length, 1);
});

test('servidor antigo (sem temPdf): nenhuma chamada', async () => {
  const { rede, A, enviar } = await montarRede();
  rede.alterar = (acao, r) => {
    if (acao === 'sincronizar' && r.ok) r.dados.meusExames.forEach(e => { delete e.temPdf; });
    return r;
  };
  await enviar(A);
  rede.chamadas.length = 0;
  assert.deepEqual(await enviarFichasPendentes(A, { gerar }), { enviadas: 0, falhas: 0 });
  assert.deepEqual(rede.chamadas, []);
});

test('um PDF que falha ao gerar não segura os outros nem a fila de exames', async () => {
  const { s, A, exame, enviar } = await montarRede();
  const ruim = await enviar(A, { idExame: 'RUSMRUSM2345' });
  for (let i = 0; i < 3; i++) await enviar(A);
  const quebra = async (e, nome) => { if (e.idExame === ruim.idExame) throw new Error('quebrou'); return gerar(e, nome); };
  let total = 0;
  for (let i = 0; i < 3; i++) total += (await enviarFichasPendentes(A, { gerar: quebra })).enviadas;
  assert.equal(total, 3);
  assert.equal(s.gas.arquivos().length, 3);
  await adicionarAFila(exame(A));
  await sincronizar(A);
  assert.equal((await itensDaFila(A.email)).length, 0);
});

test('sessão vencida: marca precisaLogin e para', async () => {
  const { s, A, enviar } = await montarRede();
  await enviar(A);
  s.avaliar("abaSistema_('Sessoes').deleteRow(2); abaSistema_('Sessoes').deleteRow(2); abaSistema_('Sessoes').deleteRow(2)");
  const r = await enviarFichasPendentes(A, { gerar });
  assert.equal(r.enviadas, 0);
  assert.equal((await obter('contas', A.email)).precisaLogin, true);
});

test('chamadas simultâneas para a mesma conta viram uma só', async () => {
  const { s, rede, A, enviar } = await montarRede();
  await enviar(A);
  rede.chamadas.length = 0;
  await Promise.all([enviarFichasPendentes(A, { gerar }), enviarFichasPendentes(A, { gerar })]);
  assert.equal(rede.chamadas.filter(a => a === 'salvarFichaPdf').length, 1);
  assert.equal(s.gas.arquivos().length, 1);
});

test('o nome do arquivo baixado não tem o nome do paciente', async () => {
  const { nomeArquivoFicha } = await import('../app/js/ficha-pdf.js');
  const { exame, A } = await montarRede();
  assert.ok(!nomeArquivoFicha(exame(A)).includes('Maria'));
});

test('servidor com erro interno: para no primeiro e espera cada vez mais', async () => {
  const { rede, A, enviar } = await montarRede();
  for (let i = 0; i < 3; i++) await enviar(A);
  rede.alterar = (acao, r) => (acao === 'salvarFichaPdf' ? { ok: false, codigo: 'INTERNO', mensagem: 'x', definitivo: false } : r);
  const t0 = Date.now();
  const uploads = async agora => {
    rede.chamadas.length = 0;
    await enviarFichasPendentes(A, { gerar, agora });
    return rede.chamadas.filter(a => a === 'salvarFichaPdf').length;
  };
  assert.equal(await uploads(t0), 1);
  assert.equal(await uploads(t0 + 0.5 * MIN), 0);
  assert.equal(await uploads(t0 + 1.1 * MIN), 1);
  assert.equal(await uploads(t0 + 3 * MIN), 0); // segunda espera: 5 min
  assert.equal(await uploads(t0 + 7 * MIN), 1);
});

test('um exame com erro interno não segura os outros', async () => {
  const { s, rede, A, enviar } = await montarRede();
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push((await enviar(A)).idExame);
  const primeiro = (await dadosSincronizados(A.email)).meusExames[0].idExame;
  let atual;
  const gerarMarcando = async (e, nome) => { atual = e.idExame; return gerar(e, nome); };
  rede.alterar = (acao, r) => (acao === 'salvarFichaPdf' && atual === primeiro ? { ok: false, codigo: 'INTERNO', mensagem: 'x', definitivo: false } : r);
  const t0 = Date.now();
  // o servidor real grava antes de alterar() trocar a resposta; o que importa é a ordem das tentativas
  await enviarFichasPendentes(A, { gerar: gerarMarcando, agora: t0 });
  assert.equal(atual, primeiro);
  await enviarFichasPendentes(A, { gerar: gerarMarcando, agora: t0 + 1.01 * MIN, limite: 1 });
  assert.notEqual(atual, undefined);
  const r = await enviarFichasPendentes(A, { gerar: gerarMarcando, agora: t0 + 10 * MIN });
  assert.equal(r.falhas, 1);
  const prontos = (await dadosSincronizados(A.email)).meusExames.filter(e => e.temPdf).map(e => e.idExame).sort();
  assert.deepEqual(prontos, ids.filter(i => i !== primeiro).sort());
  assert.equal(s.gas.arquivos().length, 3);
});

test('sem rede não gera nada; com exames na fila, o PDF espera', async () => {
  const { rede, A, exame, enviar } = await montarRede();
  await enviar(A);
  let geradas = 0;
  const contar = async (e, n) => { geradas++; return gerar(e, n); };
  rede.cai = true;
  await enviarFichasPendentes(A, { gerar: contar });
  assert.equal(geradas, 0);
  rede.cai = false;
  esquecerEsperas();
  await adicionarAFila(exame(A));
  rede.chamadas.length = 0;
  await enviarFichasPendentes(A, { gerar: contar });
  assert.deepEqual([geradas, rede.chamadas.length], [0, 0]);
});

test('o PDF sai do servidor, nunca de um rascunho que sobrou no aparelho', async () => {
  const { s, A, enviar } = await montarRede();
  const e = await enviar(A);
  await gravar('rascunhos', { ...e, sub: { ps: { '16_V_D': 9 }, nic: {}, ss: {} } });
  let ps;
  await enviarFichasPendentes(A, { gerar: async (x, n) => { ps = x.sub.ps['16_V_D']; return gerar(x, n); } });
  assert.equal(ps, 3);
  assert.equal(s.gas.arquivos().length, 1);
});

test('gerar o PDF não aparece no Log como alguém abrindo o exame', async () => {
  const { s, A, enviar } = await montarRede();
  await enviar(A);
  await enviarFichasPendentes(A, { gerar });
  const acoes = s.avaliar("lerTabela_(abaSistema_('Log'))").map(l => l.acao);
  assert.ok(!acoes.includes('abrir exame'));
  assert.ok(acoes.includes('gerar ficha'));
});

test('SESSAO de um token velho não pausa a conta que acabou de entrar de novo', async () => {
  const { rede, A, enviar } = await montarRede();
  await enviar(A);
  rede.alterar = (acao, r) => (acao === 'salvarFichaPdf' ? { ok: false, codigo: 'SESSAO', mensagem: 'x', definitivo: false } : r);
  const gerarEntrando = async (e, n) => { await gravar('contas', { ...(await obter('contas', A.email)), token: 'novo-token' }); return gerar(e, n); };
  await enviarFichasPendentes(A, { gerar: gerarEntrando });
  assert.equal((await obter('contas', A.email)).precisaLogin, false);
});

test('sincronização que chega durante o envio não é desfeita', async () => {
  const { A, enviar } = await montarRede();
  await enviar(A);
  const gerarSincronizando = async (e, n) => {
    const reg = await obter('cache', A.email + ':sinc');
    reg.dados.meusExames.push({ idExame: 'NOVX23456789', temPdf: true });
    await gravar('cache', reg);
    return gerar(e, n);
  };
  await enviarFichasPendentes(A, { gerar: gerarSincronizando });
  const lista = (await dadosSincronizados(A.email)).meusExames;
  assert.deepEqual(lista.map(x => x.temPdf), [true, true]);
});
