import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sequenciaPeriograma } from '../app/js/esquema.js';
import { criarEstadoPerio, digitar, alternarSS, voltar, irPara, alternarSSDe, sitioDoSS } from '../app/js/periograma.js';
import { exameDeTeste } from './apoio.js';

function preparar() {
  const e = exameDeTeste();
  const seq = sequenciaPeriograma(e.dentes);
  return { e, seq, st: criarEstadoPerio(seq, e.sub) };
}

test('digitar 2, 3, 3, 5: o número depois do NIC pula a SS e vai ao PS do próximo sítio', () => {
  const { e, seq, st } = preparar();
  assert.deepEqual(st, { indice: 0, campo: 'ps' });
  [2, 3, 3, 5].forEach(v => digitar(st, seq, e.sub, v));
  assert.equal(e.sub.ps['17_V_D'], 2);
  assert.equal(e.sub.nic['17_V_D'], 3);
  assert.equal(e.sub.ps['17_V_V'], 3);
  assert.equal(e.sub.nic['17_V_V'], 5);
  assert.deepEqual(st, { indice: 1, campo: 'ss' });
  assert.deepEqual(e.sub.ss, {}, 'sem sangramento marcado');
  assert.equal(typeof e.sub.ps['17_V_D'], 'number');
});

test('depois do NIC o cursor vai para a SS do mesmo sítio', () => {
  const { e, seq, st } = preparar();
  [2, 3].forEach(v => digitar(st, seq, e.sub, v));
  assert.deepEqual(st, { indice: 0, campo: 'ss' });
  assert.equal(sitioDoSS(st, seq), 0);
});

test('SS no passo SS marca e segue para o PS do próximo; de novo pela SS, desmarca e segue', () => {
  const { e, seq, st } = preparar();
  [2, 3].forEach(v => digitar(st, seq, e.sub, v));
  alternarSS(st, seq, e.sub);
  assert.deepEqual(e.sub.ss, { [seq[0].chave]: 1 });
  assert.deepEqual(st, { indice: 1, campo: 'ps' });
  voltar(st);
  assert.deepEqual(st, { indice: 0, campo: 'ss' });
  alternarSS(st, seq, e.sub);
  assert.deepEqual(e.sub.ss, {});
  assert.deepEqual(st, { indice: 1, campo: 'ps' });
});

test('SS no PS ou no NIC marca o sítio do cursor e não move', () => {
  const { e, seq, st } = preparar();
  alternarSS(st, seq, e.sub);
  assert.deepEqual(e.sub.ss, { [seq[0].chave]: 1 });
  assert.deepEqual(st, { indice: 0, campo: 'ps' });
  digitar(st, seq, e.sub, 2);
  alternarSS(st, seq, e.sub);
  assert.deepEqual(e.sub.ss, {}, 'no NIC, tocar de novo desmarca');
  assert.deepEqual(st, { indice: 0, campo: 'nic' });
});

test('voltar passa pela SS e não apaga valores', () => {
  const { e, seq, st } = preparar();
  [2, 3, 4].forEach(v => digitar(st, seq, e.sub, v));
  assert.deepEqual(st, { indice: 1, campo: 'nic' });
  const passos = [];
  for (let i = 0; i < 5; i++) { voltar(st); passos.push([st.indice, st.campo]); }
  assert.deepEqual(passos, [[1, 'ps'], [0, 'ss'], [0, 'nic'], [0, 'ps'], [0, 'ps']]);
  assert.equal(e.sub.ps[seq[1].chave], 4);
  assert.equal(e.sub.nic[seq[0].chave], 3);
});

test('último sítio: número no passo SS vai ao fim sem gravar', () => {
  const { e, seq, st } = preparar();
  seq.forEach(() => { digitar(st, seq, e.sub, 3); digitar(st, seq, e.sub, 4); });
  assert.deepEqual(st, { indice: seq.length - 1, campo: 'ss' });
  digitar(st, seq, e.sub, 5);
  assert.equal(st.indice, seq.length);
  assert.ok(!Object.values(e.sub.ps).includes(5) && !Object.values(e.sub.nic).includes(5), 'nenhum 5 gravado');
  assert.equal(criarEstadoPerio(seq, e.sub).indice, seq.length);
  const antes = JSON.stringify(e.sub);
  digitar(st, seq, e.sub, 6);
  assert.equal(JSON.stringify(e.sub), antes);
  assert.equal(sitioDoSS(st, seq), -1);
  alternarSS(st, seq, e.sub);
  assert.equal(JSON.stringify(e.sub), antes);
  voltar(st);
  assert.deepEqual(st, { indice: seq.length - 1, campo: 'ss' });
});

test('SS no cursor fica no sítio marcado mesmo depois de digitar; marcar de novo remove a chave', () => {
  const { e, seq, st } = preparar();
  alternarSS(st, seq, e.sub);
  digitar(st, seq, e.sub, 1);
  digitar(st, seq, e.sub, 1);
  assert.deepEqual(e.sub.ss, { '17_V_D': 1 });
  irPara(st, 0);
  alternarSS(st, seq, e.sub);
  assert.deepEqual(e.sub.ss, {});
});

test('voltar no sítio 0 em ps fica parado', () => {
  const { st } = preparar();
  voltar(st);
  assert.deepEqual(st, { indice: 0, campo: 'ps' });
});

test('corrigir o sítio 2 não apaga os sítios 3 a 5', () => {
  const { e, seq, st } = preparar();
  for (let i = 0; i < 6; i++) { digitar(st, seq, e.sub, 1 + i); digitar(st, seq, e.sub, 7 + i % 3); }
  const antes = JSON.stringify(e.sub);
  irPara(st, 2);
  digitar(st, seq, e.sub, 4);
  digitar(st, seq, e.sub, 4);
  assert.equal(e.sub.ps[seq[2].chave], 4);
  assert.equal(e.sub.nic[seq[2].chave], 4);
  assert.deepEqual([st.indice, st.campo], [2, 'ss']);
  for (let i = 3; i < 6; i++) {
    assert.equal(e.sub.ps[seq[i].chave], JSON.parse(antes).ps[seq[i].chave]);
    assert.equal(e.sub.nic[seq[i].chave], JSON.parse(antes).nic[seq[i].chave]);
  }
});

test('dente marcado ausente sai da sequência e o estado novo não aponta para ele', () => {
  const { e, seq, st } = preparar();
  for (let i = 0; i < 6; i++) { digitar(st, seq, e.sub, 2); digitar(st, seq, e.sub, 2); }
  e.dentes[16] = 'a';
  const nova = sequenciaPeriograma(e.dentes);
  assert.equal(nova.length, seq.length - 6);
  const st2 = criarEstadoPerio(nova, e.sub);
  assert.equal(nova[st2.indice].dente, 15);
});

test('digitar aceita 12 e cria as seções ausentes', () => {
  const { seq, st } = preparar();
  const sub = {};
  digitar(st, seq, sub, 12);
  assert.equal(sub.ps['17_V_D'], 12);
  assert.deepEqual(sub.nic, {});
  assert.deepEqual(sub.ss, {});
});

test('irPara aceita o campo; sem campo vai para o PS', () => {
  const e = { indice: 0, campo: 'ps' };
  irPara(e, 3, 'nic');
  assert.deepEqual(e, { indice: 3, campo: 'nic' });
  irPara(e, 3);
  assert.deepEqual(e, { indice: 3, campo: 'ps' });
});

test('alternarSSDe marca e desmarca um sítio qualquer, sem cursor', () => {
  const sub = {};
  alternarSSDe(sub, '37_L_D');
  assert.deepEqual(sub.ss, { '37_L_D': 1 });
  alternarSSDe(sub, '37_L_D');
  assert.deepEqual(sub.ss, {});
});
