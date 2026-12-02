import { test } from 'node:test';
import assert from 'node:assert/strict';
import { primeiroNome, linhaDaFaixa } from '../app/js/util.js';

test('primeiroNome: primeira palavra em maiúsculas', () => {
  assert.equal(primeiroNome('ana maria souza'), 'ANA');
  assert.equal(primeiroNome('  Élida  Costa '), 'ÉLIDA');
});

test('primeiroNome: nome vazio, só espaços ou ausente dá texto vazio', () => {
  assert.equal(primeiroNome('  '), '');
  assert.equal(primeiroNome(undefined), '');
  assert.equal(primeiroNome(null), '');
});

test('linhaDaFaixa: com e sem onda conhecida', () => {
  assert.equal(linhaDaFaixa('2026'), '#vempracoorte · Onda 2026');
  assert.equal(linhaDaFaixa(''), '#vempracoorte');
  assert.equal(linhaDaFaixa(undefined), '#vempracoorte');
});

test('textoContador: plural, singular, sem onda e nenhum exame', async () => {
  const { textoContador } = await import('../app/js/util.js');
  assert.equal(textoContador(12, 4, '2026'), '12 exames feitos · 4 nesta onda');
  assert.equal(textoContador(1, 1, '2026'), '1 exame feito · 1 nesta onda');
  assert.equal(textoContador(3, 0, ''), '3 exames feitos');
  assert.equal(textoContador(0, 0, '2026'), 'Nenhum exame feito ainda');
});
