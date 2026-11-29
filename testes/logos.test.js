import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = nome => readFileSync(new URL('../app/icones/' + nome, import.meta.url));
const tamanho = b => { assert.equal(b.toString('ascii', 1, 4), 'PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test('ícones nos tamanhos do manifesto', () => {
  assert.deepEqual(tamanho(ler('icone-192.png')), [192, 192]);
  assert.deepEqual(tamanho(ler('icone-512.png')), [512, 512]);
});
test('logos do cabeçalho existem, com resolução para telas de alta densidade e leves', () => {
  for (const nome of ['logo-coorte.png', 'logo-ufsm.png']) {
    const b = ler(nome);
    assert.ok(tamanho(b)[1] >= 90, nome);
    assert.ok(b.length <= 60 * 1024, `${nome}: ${b.length} bytes`);
  }
});
test('cabeçalho com as duas logos e texto alternativo', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  assert.match(html, /logo-coorte\.png" alt="Coorte de Adolescentes"/);
  assert.match(html, /logo-ufsm\.png" alt="Universidade Federal de Santa Maria"/);
});
