import test from 'node:test';
import assert from 'node:assert/strict';
import { CORES } from '../app/js/config.js';
import { valorIcdas, codigoIcdas, corIcdas, svgDente, gravarFace, nomeFace } from '../app/js/odontograma.js';

test('codigoIcdas combina escore, atividade e restauração', () => {
  assert.equal(codigoIcdas({ s: '2', a: 'a', r: '' }), '2a');
  assert.equal(codigoIcdas({ s: '0', a: '', r: 'RC' }), 'RC');
  assert.equal(codigoIcdas({ s: '3', a: 'i', r: 'AMG' }), 'AMG/3i');
  assert.equal(codigoIcdas({ s: '0', a: 'a', r: '' }), '0');
  assert.equal(codigoIcdas({ s: '', a: '', r: '' }), '');
});

test('corIcdas por faixa de escore', () => {
  assert.equal(corIcdas({ s: '5', a: '', r: '' }), CORES.icdas56);
  assert.equal(corIcdas({ s: '3', a: '', r: '' }), CORES.icdas34);
  assert.equal(corIcdas({ s: '1', a: '', r: '' }), CORES.icdas12);
  assert.equal(corIcdas({ s: '0', a: '', r: '' }), CORES.icdas0);
  assert.equal(corIcdas({ s: '', a: '', r: 'RC' }), CORES.restauracao);
  assert.equal(corIcdas({ s: '', a: '', r: '' }), null);
});

test('valorIcdas devolve face vazia quando não há registro', () => {
  assert.deepEqual(valorIcdas({ icdas: {} }, 16, 'O'), { s: '', a: '', r: '' });
  assert.deepEqual(valorIcdas({}, 16, 'O'), { s: '', a: '', r: '' });
  assert.deepEqual(valorIcdas({ icdas: { 16: { O: { s: '2', a: 'a', r: '' } } } }, 16, 'O'), { s: '2', a: 'a', r: '' });
});

test('gravarFace grava só s, a, r e remove face e dente vazios', () => {
  const ex = { icdas: {} };
  gravarFace(ex, 16, 'O', { s: '2', a: 'a', r: '', obs: 'x' });
  assert.deepEqual(ex.icdas['16'], { O: { s: '2', a: 'a', r: '' } });
  gravarFace(ex, 16, 'M', { s: '', a: '', r: 'RC' });
  assert.deepEqual(Object.keys(ex.icdas['16']).sort(), ['M', 'O']);
  gravarFace(ex, 16, 'O', { s: '', a: '', r: '' });
  assert.deepEqual(Object.keys(ex.icdas['16']), ['M']);
  gravarFace(ex, 16, 'M', { s: '', a: '', r: '' });
  assert.equal('16' in ex.icdas, false);
});

test('gravarFace cria exame.icdas quando ausente e limpa atividade sem escore', () => {
  const ex = {};
  gravarFace(ex, 11, 'V', { s: '0', a: 'a', r: '' });
  assert.deepEqual(ex.icdas['11'].V, { s: '0', a: '', r: '' });
});

test('nomeFace', () => {
  assert.equal(nomeFace(11, 'O'), 'Incisal');
  assert.equal(nomeFace(16, 'O'), 'Oclusal');
  assert.equal(nomeFace(16, 'L'), 'Palatina');
  assert.equal(nomeFace(36, 'L'), 'Lingual');
});

test('svgDente mostra códigos e cores; destaca a face selecionada', () => {
  const ex = { dentes: { 16: 'p' }, icdas: { 16: { O: { s: '5', a: 'a', r: '' }, M: { s: '', a: '', r: 'RC' } } } };
  const svg = svgDente(ex, 16, 'O');
  assert.match(svg, /^<svg /);
  assert.match(svg, />5a</);
  assert.match(svg, />RC</);
  assert.ok(svg.includes(CORES.icdas56));
  assert.ok(svg.includes(CORES.restauracao));
  assert.match(svg, /class="face selecionada"/);
  assert.equal((svg.match(/data-face=/g) || []).length, 6);
});
