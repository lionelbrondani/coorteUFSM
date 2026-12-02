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

test('finalizarExame: falha ao descartar o rascunho vem marcada etapa "rascunho" e o exame já está na fila', async () => {
  const e = novoExame({ conta, pacienteNovo, onda: 1 });
  await salvarRascunho(e);
  await assert.rejects(finalizarExame(e, { descartarRascunho: async () => { throw new Error('banco travou'); } }),
    erro => erro.etapa === 'rascunho');
  assert.equal((await itensDaFila(conta.email)).length, 1);
  await assert.rejects(finalizarExame(e, { adicionarAFila: async () => { throw new Error('x'); } }), erro => erro.etapa === 'fila');
  await finalizarExame(e); // repetir não duplica (mesmo idEnvio)
  assert.equal((await itensDaFila(conta.email)).length, 1);
});

test('salvarRascunho não sobrescreve rascunho mais novo (instância velha de um exame reaberto)', async () => {
  const original = novoExame({ conta, pacienteNovo, onda: 1 });
  await salvarRascunho(original);
  const velha = structuredClone(await obter('rascunhos', original.idExame)); // tela aberta antes
  const nova = structuredClone(velha);                                       // exame reaberto
  await new Promise(r => setTimeout(r, 5));
  nova.peso = 40;
  await salvarRascunho(nova);
  velha.gps = null; // GPS tardio da instância velha
  await assert.rejects(salvarRascunho(velha), erro => erro.codigo === 'DESATUALIZADO');
  const guardado = await obter('rascunhos', original.idExame);
  assert.equal(guardado.peso, 40);
  assert.equal(guardado.gps, undefined);
  nova.altura = 150; // a instância atual continua gravando normalmente
  await salvarRascunho(nova);
  assert.equal((await obter('rascunhos', original.idExame)).altura, 150);
});

test('abasConcluidas: exame novo não tem etapa concluída', async () => {
  const { abasConcluidas } = await import('../app/js/exame.js');
  assert.deepEqual([...abasConcluidas(novoExame({ conta, pacienteNovo, onda: 1 }))], []);
});

test('abasConcluidas: identificação com peso, altura e examinador', async () => {
  const { abasConcluidas } = await import('../app/js/exame.js');
  const e = novoExame({ conta, pacienteNovo, onda: 1 });
  Object.assign(e, { peso: 50, altura: 160, examinador: '' });
  assert.ok(!abasConcluidas(e).has('identificacao'), 'falta examinador');
  e.examinador = 'Ana';
  assert.ok(abasConcluidas(e).has('identificacao'));
});

test('abasConcluidas: supra com uma marca, sub não realizado, ICDAS com uma face', async () => {
  const { abasConcluidas } = await import('../app/js/exame.js');
  const e = novoExame({ conta, pacienteNovo, onda: 1 });
  e.supra = { ipv: { '16_V_D': 1 }, isg: {}, frp: {} };
  e.naoRealizadas = { sub: 'recusou' };
  e.icdas = { 16: { O: { s: '0', a: '', r: '' } } };
  assert.deepEqual([...abasConcluidas(e)].sort(), ['icdas', 'sub', 'supra']);
});
