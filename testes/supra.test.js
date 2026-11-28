import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alternarMarca } from '../app/js/supra.js';
import { exameDeTeste } from './apoio.js';

test('marcar e desmarcar 16_V_D em IPV deixa supra.ipv vazio', () => {
  const e = exameDeTeste();
  assert.equal(alternarMarca(e, 'ipv', '16_V_D'), true);
  assert.deepEqual(e.supra.ipv, { '16_V_D': 1 });
  assert.equal(alternarMarca(e, 'ipv', '16_V_D'), false);
  assert.deepEqual(e.supra.ipv, {});
});

test('dente ausente não é alterado', () => {
  const e = exameDeTeste();
  e.dentes[16] = 'a';
  assert.equal(alternarMarca(e, 'ipv', '16_V_D'), false);
  assert.deepEqual(e.supra.ipv, {});
});

test('dente não examinável não é alterado', () => {
  const e = exameDeTeste();
  e.dentes[16] = 'x';
  assert.equal(alternarMarca(e, 'isg', '16_V_D'), false);
  assert.deepEqual(e.supra.isg, {});
});

test('IPV e ISG no mesmo sítio são independentes', () => {
  const e = exameDeTeste();
  alternarMarca(e, 'ipv', '16_V_D');
  alternarMarca(e, 'isg', '16_V_D');
  alternarMarca(e, 'ipv', '16_V_D');
  assert.deepEqual(e.supra.ipv, {});
  assert.deepEqual(e.supra.isg, { '16_V_D': 1 });
});

test('cria supra e o índice quando não existem', () => {
  const e = exameDeTeste({ supra: undefined });
  assert.equal(alternarMarca(e, 'frp', '36_L_M'), true);
  assert.deepEqual(e.supra.frp, { '36_L_M': 1 });
});
