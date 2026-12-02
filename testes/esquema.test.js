import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as E from '../app/js/esquema.js';
test('28 dentes na ordem da ficha', () => {
  assert.equal(E.DENTES.length, 28);
  assert.deepEqual(E.DENTES.slice(0, 8), [17,16,15,14,13,12,11,21]);
  assert.deepEqual(E.DENTES.slice(-2), [36,37]);
});
test('ordem dos sítios segue a tabela impressa', () => {
  assert.deepEqual(E.sitiosDaFace(16, 'V'), ['D','V','M']);
  assert.deepEqual(E.sitiosDaFace(21, 'V'), ['M','V','D']);
  assert.deepEqual(E.sitiosDaFace(36, 'L'), ['M','L','D']);
  assert.equal(E.faceInterna(26), 'P'); assert.equal(E.faceInterna(46), 'L');
});
test('sequência completa tem 168 sítios e começa em 17_V_D', () => {
  const s = E.sequenciaPeriograma(E.dentesPadrao());
  assert.equal(s.length, 168);
  assert.deepEqual(s.slice(0, 4).map(x => x.chave), ['17_V_D','17_V_V','17_V_M','16_V_D']);
  assert.equal(s[42].chave, '17_P_D');      // começa a palatina depois de 14 dentes × 3
  assert.equal(s[84].chave, '47_V_D');
  assert.equal(s[167].chave, '37_L_D');
});
test('ausente e não examinável são pulados; decíduo não', () => {
  const d = { ...E.dentesPadrao(), 17: 'a', 16: 'x', 15: 'd' };
  const s = E.sequenciaPeriograma(d);
  assert.equal(s.length, 168 - 12);
  assert.equal(s[0].chave, '15_V_D');
});
test('QUADRANTES: dentes de cada quadrante na ordem da ficha', () => {
  assert.deepEqual(E.QUADRANTES.map(x => x.q), [1, 2, 3, 4]);
  assert.deepEqual(E.QUADRANTES[0].dentes, [17, 16, 15, 14, 13, 12, 11]);
  assert.deepEqual(E.QUADRANTES[2].dentes, [31, 32, 33, 34, 35, 36, 37]);
  assert.deepEqual(E.QUADRANTES[3].dentes, [47, 46, 45, 44, 43, 42, 41]);
});
test('sequenciaQuadrante: vestibular dos 7 dentes, depois a face interna', () => {
  const q1 = E.sequenciaQuadrante(E.dentesPadrao(), 1);
  assert.equal(q1.length, 42);
  assert.deepEqual(q1.slice(0, 3).map(x => x.chave), ['17_V_D', '17_V_V', '17_V_M']);
  assert.equal(q1[21].chave, '17_P_D');
  assert.equal(q1[41].chave, '11_P_M');
  const q4 = E.sequenciaQuadrante(E.dentesPadrao(), 4);
  assert.equal(q4[0].chave, '47_V_D');
  assert.equal(q4[21].chave, '47_L_D');
  assert.equal(E.sequenciaQuadrante(E.dentesPadrao(), 2)[0].chave, '21_V_M');
});
test('sequenciaQuadrante: ausente e não examinável saem; decíduo fica', () => {
  const q1 = E.sequenciaQuadrante({ ...E.dentesPadrao(), 17: 'a', 16: 'x', 15: 'd' }, 1);
  assert.equal(q1.length, 30); // 42 − 2 dentes × 6 sítios
  assert.equal(q1[0].chave, '15_V_D');
});
