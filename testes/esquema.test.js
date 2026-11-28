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
