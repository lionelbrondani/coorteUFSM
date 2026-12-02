import { test } from 'node:test';
import assert from 'node:assert/strict';

const AGORA = Date.parse('2026-12-02T10:00:00Z');
const ha = min => ({ servidorEm: new Date(AGORA - min * 60000).toISOString(), pacientes: [] });

test('precisaAtualizarLista: só com internet e lista com mais de 2 minutos', async () => {
  const { precisaAtualizarLista, IDADE_MAXIMA_LISTA_MS } = await import('../app/js/telas/escolher-paciente.js');
  assert.equal(IDADE_MAXIMA_LISTA_MS, 120000);
  assert.equal(precisaAtualizarLista({ dados: ha(10), agora: AGORA, online: false }), false, 'offline');
  assert.equal(precisaAtualizarLista({ dados: null, agora: AGORA, online: true }), true, 'sem lista');
  assert.equal(precisaAtualizarLista({ dados: ha(3), agora: AGORA, online: true }), true, '3 min');
  assert.equal(precisaAtualizarLista({ dados: ha(1), agora: AGORA, online: true }), false, '1 min');
  assert.equal(precisaAtualizarLista({ dados: { pacientes: [] }, agora: AGORA, online: true }), true, 'sem servidorEm');
  assert.equal(precisaAtualizarLista({ dados: { servidorEm: 'ontem', pacientes: [] }, agora: AGORA, online: true }), true, 'servidorEm inválido');
});
