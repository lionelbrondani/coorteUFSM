import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exameDeTeste } from './apoio.js';
import { dentesPadrao } from '../app/js/esquema.js';
import { fichaHtml } from '../app/js/telas/ficha-html.js';

const casa = (html, linha, chave) => {
  const m = html.match(new RegExp(`<td[^>]*data-linha="${linha}" data-chave="${chave}"[^>]*>([^<]*)</td>`));
  assert.ok(m, `casa ${linha} ${chave}`);
  return { texto: m[1], tag: m[0] };
};

test('ordem da ficha: cabeçalho, supra, sub (PS, NIC, SS), ICDAS, índices', () => {
  const h = fichaHtml(exameDeTeste(), { nome: 'Maria Silva' });
  const pos = ['Maria Silva', 'supragengiva', 'data-linha="IPV"', 'data-linha="ISG"', 'data-linha="FRP"', 'subgengiva', 'data-linha="PS"', 'data-linha="NIC"', 'data-linha="SS"', 'ICDAS e restaurações', 'Índices'].map(t => h.indexOf(t));
  assert.ok(pos.every(p => p >= 0), JSON.stringify(pos));
  assert.deepEqual(pos, [...pos].sort((a, b) => a - b));
});

test('valores nas casas: PS, NIC, zero aparece, não medido vazio', () => {
  const h = fichaHtml(exameDeTeste({ sub: { ps: { '16_V_D': 12, '16_V_V': 0 }, nic: { '16_V_D': 4 }, ss: { '16_V_D': 1 } }, supra: { ipv: { '37_L_D': 1 }, isg: {}, frp: {} } }), { nome: '' });
  assert.equal(casa(h, 'PS', '16_V_D').texto, '12');
  assert.equal(casa(h, 'PS', '16_V_V').texto, '0');
  assert.equal(casa(h, 'NIC', '16_V_D').texto, '4');
  assert.equal(casa(h, 'NIC', '16_V_V').texto, '');
  assert.equal(casa(h, 'SS', '16_V_D').texto, '1');
  assert.equal(casa(h, 'SS', '16_V_V').texto, '0');
  assert.equal(casa(h, 'IPV', '37_L_D').texto, '1');
  assert.match(casa(h, 'IPV', '37_L_D').tag, /marcada/);
  assert.equal(casa(h, 'ISG', '37_L_D').texto, '0');
});

test('dente ausente fica apagado e sem valores', () => {
  const h = fichaHtml(exameDeTeste({ dentes: { ...dentesPadrao(), 17: 'a' } }), { nome: '' });
  assert.match(casa(h, 'PS', '17_V_D').tag, /apagado/);
  assert.equal(casa(h, 'IPV', '17_V_D').texto, '');
});

test('seção não realizada mostra o motivo, escapado', () => {
  const h = fichaHtml(exameDeTeste({ naoRealizadas: { sub: 'não <quis>' } }), { nome: '' });
  assert.ok(h.includes('Não realizado: não &lt;quis&gt;'));
  assert.ok(!h.includes('data-linha="PS"'));
});

test('nome escapado; data em DD/MM/AAAA; legenda do FRP', () => {
  const h = fichaHtml(exameDeTeste(), { nome: '<b>x</b>' });
  assert.ok(h.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(h.includes('28/11/2026'));
  assert.ok(h.includes('FRP: fator retentivo de placa'));
});

test('sítio sem dado fica vazio, não zero', () => {
  const h = fichaHtml(exameDeTeste({ semDado: { ipv: { '16_V_D': 1 }, isg: {}, frp: {}, ss: { '16_V_V': 1 } } }), { nome: '' });
  assert.equal(casa(h, 'IPV', '16_V_D').texto, '');
  assert.equal(casa(h, 'ISG', '16_V_D').texto, '0');
  assert.equal(casa(h, 'SS', '16_V_V').texto, '');
});

test('decíduo aparece com o número dele nas tabelas e no ICDAS', () => {
  const h = fichaHtml(exameDeTeste({ dentes: { ...dentesPadrao(), 15: 'd' } }), { nome: '' });
  assert.equal(h.match(/>55<small>decíduo<\/small>/g).length, 2); // supra e sub
  assert.ok(h.includes('<span>55</span>'));
  assert.ok(!/>15</.test(h));
});
