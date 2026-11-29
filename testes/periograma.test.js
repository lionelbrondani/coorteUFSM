import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sequenciaPeriograma } from '../app/js/esquema.js';
import { criarEstadoPerio, digitar, alternarSS, voltar, irPara, alternarSSDe } from '../app/js/periograma.js';
import { exameDeTeste } from './apoio.js';

function preparar() {
  const e = exameDeTeste();
  const seq = sequenciaPeriograma(e.dentes);
  return { e, seq, st: criarEstadoPerio(seq, e.sub) };
}

test('digitar 2, 3, 3, 5 grava PS/NIC dos dois primeiros sítios e deixa o cursor no 3º em ps', () => {
  const { e, seq, st } = preparar();
  assert.deepEqual(st, { indice: 0, campo: 'ps' });
  [2, 3, 3, 5].forEach(v => digitar(st, seq, e.sub, v));
  assert.equal(e.sub.ps['17_V_D'], 2);
  assert.equal(e.sub.nic['17_V_D'], 3);
  assert.equal(e.sub.ps['17_V_V'], 3);
  assert.equal(e.sub.nic['17_V_V'], 5);
  assert.deepEqual(st, { indice: 2, campo: 'ps' });
  assert.equal(typeof e.sub.ps['17_V_D'], 'number');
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

test('voltar duas vezes a partir do sítio 2 em ps chega ao sítio 1 em ps, sem apagar valores', () => {
  const { e, seq, st } = preparar();
  [2, 3, 3, 5].forEach(v => digitar(st, seq, e.sub, v));
  voltar(st);
  assert.deepEqual(st, { indice: 1, campo: 'nic' });
  voltar(st);
  assert.deepEqual(st, { indice: 1, campo: 'ps' });
  assert.equal(e.sub.nic['17_V_V'], 5);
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
  assert.deepEqual(st, { indice: 3, campo: 'ps' });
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

test('tudo preenchido leva o cursor ao fim; digitar e SS no fim não fazem nada', () => {
  const { e, seq, st } = preparar();
  seq.forEach(() => { digitar(st, seq, e.sub, 3); digitar(st, seq, e.sub, 4); });
  assert.equal(st.indice, seq.length);
  assert.equal(criarEstadoPerio(seq, e.sub).indice, seq.length);
  const antes = JSON.stringify(e.sub);
  digitar(st, seq, e.sub, 5);
  alternarSS(st, seq, e.sub);
  assert.equal(JSON.stringify(e.sub), antes);
  voltar(st);
  assert.deepEqual(st, { indice: seq.length - 1, campo: 'nic' });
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
