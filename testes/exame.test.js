import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { gravar, obter, listarPorEmail } from '../app/js/db.js';
import { itensDaFila } from '../app/js/fila.js';
import { novoExame, salvarRascunho, rascunhosDe, finalizarExame, pendencias } from '../app/js/exame.js';
import { capturarLocalizacao } from '../app/js/gps.js';

const conta = { idUsuario: 'U1', email: 'aluno@exemplo.com', nome: 'Aluno Um' };
const pacienteNovo = { nome: 'Fulano', nascimento: '2014-03-02' };

beforeEach(async () => {
  for (const r of await listarPorEmail('rascunhos', conta.email)) await (await import('../app/js/db.js')).remover('rascunhos', r.idExame);
  for (const i of await itensDaFila(conta.email)) await (await import('../app/js/fila.js')).descartarItem(i.idEnvio);
});

test('novoExame com pacienteNovo gera código provisório e identificadores', () => {
  const e = novoExame({ conta, pacienteNovo, onda: 1 });
  assert.match(e.codigoPaciente, /^P-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  assert.match(e.idExame, /^[2-9A-HJ-NP-Z]{12}$/);
  assert.equal(e.pacienteNovo.nome, 'Fulano');
  assert.equal(e.examinador, 'Aluno Um');
  assert.match(e.dataExame, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(Object.keys(e.dentes).length, 28);
  const existente = novoExame({ conta, paciente: { codigo: 'ABCD-2345' }, onda: 1 });
  assert.equal(existente.codigoPaciente, 'ABCD-2345');
  assert.equal(existente.pacienteNovo, null);
});

test('salvarRascunho grava e atualiza atualizadoEm', async () => {
  const e = novoExame({ conta, pacienteNovo, onda: 1 });
  await salvarRascunho(e);
  assert.equal((await obter('rascunhos', e.idExame)).idExame, e.idExame);
  assert.equal((await rascunhosDe(conta.email)).length, 1);
});

test('salvarRascunho rejeita quando a gravação falha', async () => {
  const e = novoExame({ conta, pacienteNovo, onda: 1 });
  const falha = async () => { throw new Error('disco cheio'); };
  await assert.rejects(salvarRascunho(e, { gravar: falha }), /disco cheio/);
});

test('finalizarExame põe na fila e apaga o rascunho', async () => {
  const e = novoExame({ conta, pacienteNovo, onda: 1 });
  await salvarRascunho(e);
  await finalizarExame(e);
  const itens = await itensDaFila(conta.email);
  assert.equal(itens.length, 1);
  assert.equal(itens[0].idEnvio, e.idEnvio);
  assert.equal(itens[0].envio.gps, null);
  assert.equal(await obter('rascunhos', e.idExame), undefined);
});

test('finalizarExame com a fila falhando mantém o rascunho', async () => {
  const e = novoExame({ conta, pacienteNovo, onda: 1 });
  await salvarRascunho(e);
  await assert.rejects(finalizarExame(e, { adicionarAFila: async () => { throw new Error('sem espaço'); } }), /sem espaço/);
  assert.ok(await obter('rascunhos', e.idExame));
  assert.equal((await itensDaFila(conta.email)).length, 0);
});

test('capturarLocalizacao: sucesso, erro e timeout', async () => {
  const ok = { getCurrentPosition: s => s({ coords: { latitude: -29.7, longitude: -53.7, accuracy: 9 } }) };
  assert.deepEqual(await capturarLocalizacao(ok), { lat: -29.7, lng: -53.7, precisao: 9 });
  const erro = { getCurrentPosition: (s, f) => f({ code: 1 }) };
  assert.equal(await capturarLocalizacao(erro), null);
  const mudo = { getCurrentPosition: () => {} };
  assert.equal(await capturarLocalizacao(mudo, 50), null);
  assert.equal(await capturarLocalizacao(null), null);
});

test('pendencias de exame vazio lista os seis avisos; não realizado dispensa o aviso', () => {
  const e = novoExame({ conta: { ...conta, nome: '' }, pacienteNovo, onda: 1 });
  assert.deepEqual(pendencias(e), [
    'Peso não preenchido', 'Altura não preenchida', 'Examinador não informado',
    'Supragengival vazio', 'Subgengival vazio', 'ICDAS vazio']);
  e.naoRealizadas.supra = 'sem tempo';
  e.supra.ipv['16_V_D'] = 1;
  e.sub.ps['16_V_D'] = 3;
  assert.ok(!pendencias(e).includes('Supragengival vazio'));
  assert.ok(!pendencias(e).includes('Subgengival vazio'));
});
