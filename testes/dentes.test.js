import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DENTES, dentesPadrao } from '../app/js/esquema.js';
import { numeroDeciduo, numeroNaBoca, proximoEstado, alternarDeciduo } from '../app/js/dentes.js';

test('decíduo correspondente de cada quadrante', () => {
  assert.deepEqual([15, 11, 21, 25, 31, 35, 41, 45].map(numeroDeciduo), ['55', '51', '61', '65', '71', '75', '81', '85']);
});

test('primeiro e segundo molares permanentes não têm decíduo', () => {
  assert.deepEqual(DENTES.filter(d => !numeroDeciduo(d)), [17, 16, 26, 27, 47, 46, 36, 37]);
});

test('numeroNaBoca: decíduo muda o número; os outros estados não', () => {
  const dentes = { ...dentesPadrao(), 15: 'd', 14: 'a', 13: 'x', 16: 'd' };
  assert.deepEqual([15, 14, 13, 12, 16].map(d => numeroNaBoca(dentes, d)), ['55', '14', '13', '12', '16']);
  assert.equal(numeroNaBoca(undefined, 15), '15');
});

test('toque no dente: presente, ausente, não examinável; do decíduo vai para ausente', () => {
  assert.deepEqual(['p', 'a', 'x', 'd'].map(proximoEstado), ['a', 'x', 'p', 'a']);
});

test('alternarDeciduo troca pelo decíduo e desfaz, qualquer que seja o estado', () => {
  const dentes = { ...dentesPadrao(), 14: 'a' };
  alternarDeciduo(dentes, 15);
  alternarDeciduo(dentes, 14);
  assert.equal(dentes[15], 'd');
  assert.equal(dentes[14], 'd');
  alternarDeciduo(dentes, 15);
  assert.equal(dentes[15], 'p');
});

test('alternarDeciduo não muda dente sem decíduo correspondente', () => {
  const dentes = dentesPadrao();
  alternarDeciduo(dentes, 16);
  assert.equal(dentes[16], 'p');
});
