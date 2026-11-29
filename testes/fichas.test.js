import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { montarRede, limparBanco } from './apoio-rede.js';
import { dadosSincronizados, sincronizar, itensDaFila, adicionarAFila } from '../app/js/fila.js';
import { obter } from '../app/js/db.js';
import { enviarFichasPendentes, base64De } from '../app/js/fichas.js';

beforeEach(limparBanco);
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
  assert.deepEqual(await enviarFichasPendentes(A, { gerar }), { enviadas: 1, falhas: 0 });
  assert.equal(s.gas.arquivos().length, 1);
});

test('a resposta se perde depois de o servidor gravar: o reenvio não duplica', async () => {
  const { s, rede, A, enviar } = await montarRede();
  await enviar(A);
  rede.alterar = (acao, r) => { if (acao === 'salvarFichaPdf') throw new TypeError('caiu'); return r; };
  assert.equal((await enviarFichasPendentes(A, { gerar })).falhas, 1);
  rede.alterar = null;
  assert.equal((await enviarFichasPendentes(A, { gerar })).enviadas, 1);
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
  const ruim = await enviar(A, { idExame: 'RUSMRUSM2345' }); // código próprio: a desistência vale até fechar o app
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
