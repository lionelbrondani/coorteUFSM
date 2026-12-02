import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { exameDeTeste } from './apoio.js';
import { abrirBanco, gravar } from '../app/js/db.js';
import { adicionarAFila } from '../app/js/fila.js';
import { listaMeusExames, contarMeusExames } from '../app/js/meus-exames.js';

const EMAIL = 'ana@exemplo.com';

async function cache(dados) {
  await gravar('cache', { chave: `${EMAIL}:sinc`, dados });
}
const enviado = (idExame, dataExame, extra) => ({
  idExame, codigoPaciente: 'ABCD-2345', dataExame, recebidoEm: dataExame + 'T10:00:00Z',
  IPV_pct: 10, ISG_pct: '', PS_media: 2.5, ICDAS_lesoes: 3, ...extra,
});

beforeEach(async () => {
  const db = await abrirBanco();
  for (const loja of ['fila', 'cache']) {
    await new Promise((res, rej) => {
      const r = db.transaction(loja, 'readwrite').objectStore(loja).clear();
      r.onsuccess = res; r.onerror = rej;
    });
  }
});

test('2 enviados + 1 na fila: 3 itens com as situações certas, data decrescente', async () => {
  await cache({
    onda: 2026, pacientes: [{ codigo: 'ABCD-2345', nome: 'Maria Silva' }],
    meusExames: [enviado('E1', '2026-11-20'), enviado('E2', '2026-11-25')],
  });
  await adicionarAFila(exameDeTeste({ idExame: 'E3', idEnvio: 'v3', email: EMAIL, dataExame: '2026-11-28',
    codigoPaciente: 'P-AAAA-BBBB', pacienteNovo: { nome: 'João Novo' } }));
  const lista = await listaMeusExames(EMAIL);
  assert.deepEqual(lista.map(i => [i.idExame, i.situacao]), [['E3', 'aguardando'], ['E2', 'enviado'], ['E1', 'enviado']]);
  assert.equal(lista[0].nomePaciente, 'João Novo');
  assert.equal(lista[1].nomePaciente, 'Maria Silva');
});

test('item na fila e também em meusExames aparece uma vez, como enviado', async () => {
  await cache({ onda: 2026, pacientes: [], meusExames: [enviado('E1', '2026-11-20')] });
  await adicionarAFila(exameDeTeste({ idExame: 'E1', idEnvio: 'v1', email: EMAIL, dataExame: '2026-11-20' }));
  const lista = await listaMeusExames(EMAIL);
  assert.equal(lista.length, 1);
  assert.equal(lista[0].situacao, 'enviado');
});

test('item da fila com erro vira situação erro com a mensagem; sem cache funciona', async () => {
  const item = await adicionarAFila(exameDeTeste({ idExame: 'E9', idEnvio: 'v9', email: EMAIL }));
  await gravar('fila', { ...item, erro: 'Paciente não encontrado' });
  const lista = await listaMeusExames(EMAIL);
  assert.equal(lista[0].situacao, 'erro');
  assert.equal(lista[0].erro, 'Paciente não encontrado');
  assert.equal(lista[0].nomePaciente, '');
});

test('contarMeusExames: total e os da onda, sem contar duas vezes', async () => {
  await cache({ onda: 2026, pacientes: [], meusExames: [enviado('E1', '2026-11-20'), enviado('E0', '2025-05-01')] });
  await adicionarAFila(exameDeTeste({ idExame: 'E1', idEnvio: 'v1', email: EMAIL, dataExame: '2026-11-20' }));
  await adicionarAFila(exameDeTeste({ idExame: 'E2', idEnvio: 'v2', email: EMAIL, dataExame: '2026-11-27' }));
  const c = await contarMeusExames(EMAIL);
  assert.deepEqual(c, { total: 3, naOnda: 2, onda: '2026' });
});

test('temPdf vai para a lista: falso é PDF pendente; servidor antigo não informa', async () => {
  await cache({ onda: 2026, pacientes: [], meusExames: [enviado('E1', '2026-11-20', { temPdf: false }), enviado('E2', '2026-11-21', { temPdf: true }), enviado('E3', '2026-11-22')] });
  assert.deepEqual((await listaMeusExames(EMAIL)).map(i => [i.idExame, i.pdfPendente]), [['E3', false], ['E2', false], ['E1', true]]);
});
