import { test } from 'node:test'; import assert from 'node:assert/strict';
import { dentesPadrao } from '../app/js/esquema.js';
import { calcularResumos } from '../app/js/resumos.js';
import { colunasColetas, linhaColetas, exameDeLinha } from '../app/js/tabulacao.js';
import { exameDeTeste, metaDeTeste } from './apoio.js';

test('1488 colunas únicas', () => { const c = colunasColetas(); assert.equal(c.length, 1488); assert.equal(new Set(c).size, 1488); });
test('linha usa 0/1 só no banco e vazio para ausente', () => {
  const ex = exameDeTeste({ dentes: { ...dentesPadrao(), 17: 'a' }, supra: { ipv: { '16_V_D': 1 }, isg: {}, frp: {} },
                            sub: { ps: { '16_V_D': 3 }, nic: { '16_V_D': 4 }, ss: { '16_V_D': 1 } } });
  const l = linhaColetas(ex, metaDeTeste());
  assert.equal(l.IPV_16_V_D, 1); assert.equal(l.IPV_16_V_M, 0); assert.equal(l.IPV_17_V_D, '');
  assert.equal(l.PS_16_V_D, 3); assert.equal(l.NIC_16_V_D, 4); assert.equal(l.SS_16_V_D, 1); assert.equal(l.PS_16_V_M, '');
  assert.equal(l.DENTE_17, 0); assert.equal(l.DENTE_16, 1);
  assert.equal(Object.keys(l).length, 1488);
});
test('resumos', () => {
  const r = calcularResumos(exameDeTeste({ supra: { ipv: { '16_V_D': 1, '16_V_V': 1, '16_V_M': 1 }, isg: {}, frp: {} } }));
  assert.equal(r.IPV_pct, 1.8);            // 3 / (28×6) = 1,79%
  assert.equal(r.dentesPresentes, 28);
});
test('seção não realizada fica vazia', () => {
  const l = linhaColetas(exameDeTeste({ naoRealizadas: { sub: 'paciente recusou' } }), metaDeTeste());
  assert.equal(l.PS_16_V_D, ''); assert.equal(l.SS_pct, ''); assert.match(l.naoRealizadas, /recusou/);
});
test('ordem das colunas', () => {
  const c = colunasColetas();
  assert.equal(c[0], 'idExame'); assert.equal(c[16], 'versaoApp');
  assert.deepEqual(c.slice(17, 20), ['peso', 'altura', 'aparelhoOrto']);
  assert.equal(c[20], 'IPV_17_V_D'); assert.equal(c[c.length - 1], 'naoRealizadas');
  assert.equal(c[c.length - 29], 'DENTE_17');
});
test('resumos: médias, PS4mais, ICDAS e dentes', () => {
  const ex = exameDeTeste({
    dentes: { ...dentesPadrao(), 17: 'a', 16: 'd', 15: 'x' },
    sub: { ps: { '16_V_D': 4, '16_V_V': 3, '16_V_M': 5 }, nic: { '16_V_D': 1, '16_V_V': 2 }, ss: { '16_V_D': 1 } },
    icdas: { 16: { O: { s: '2', a: 'a', r: '' }, V: { s: '0', a: '', r: 'r' }, M: { s: '5', a: 'i', r: '' } },
             17: { O: { s: '3', a: 'a', r: '' } } },
  });
  const r = calcularResumos(ex);
  assert.equal(r.PS_media, 4); assert.equal(r.NIC_media, 1.5); assert.equal(r.PS4mais, 2);
  assert.equal(r.SS_pct, Math.round(1 / 26 / 6 * 1000) / 10);
  assert.equal(r.ICDAS_lesoes, 2); assert.equal(r.ICDAS_ativas, 1); assert.equal(r.restauradas, 1);
  assert.equal(r.dentesPresentes, 26);
});
test('sem dente examinável ou seção não realizada: percentuais vazios', () => {
  const todos = {}; Object.keys(dentesPadrao()).forEach((d) => { todos[d] = 'a'; });
  const r = calcularResumos(exameDeTeste({ dentes: todos }));
  assert.equal(r.IPV_pct, ''); assert.equal(r.PS_media, ''); assert.equal(r.dentesPresentes, 0);
  const r2 = calcularResumos(exameDeTeste({ naoRealizadas: { supra: 'x', icdas: 'y' } }));
  assert.equal(r2.IPV_pct, ''); assert.equal(r2.FRP_pct, ''); assert.equal(r2.ICDAS_lesoes, '');
  assert.equal(r2.SS_pct, 0);
});
test('ICDAS/ATIV/REST e naoRealizadas em JSON', () => {
  const l = linhaColetas(exameDeTeste({ icdas: { 16: { O: { s: '2', a: 'a', r: '' } } }, naoRealizadas: { supra: 'sem tempo' } }), metaDeTeste());
  assert.equal(l.ICDAS_16_O, '2'); assert.equal(l.ATIV_16_O, 'a'); assert.equal(l.REST_16_O, ''); assert.equal(l.ICDAS_16_V, '');
  assert.equal(l.IPV_16_V_D, ''); assert.equal(l.naoRealizadas, JSON.stringify({ supra: 'sem tempo' }));
  assert.equal(linhaColetas(exameDeTeste(), metaDeTeste()).naoRealizadas, '');
  assert.equal(l.latitude, -29.7); assert.equal(l.codigoPaciente, 'ABCD-2345'); assert.equal(l.idadeMeses, 150);
});

// Como a planilha devolve: tudo texto.
const textoDe = l => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v == null ? '' : String(v)]));
const ida = ex => exameDeLinha(textoDe(linhaColetas(ex, metaDeTeste())));
test('exameDeLinha desfaz linhaColetas', () => {
  const ex = exameDeTeste({ dentes: { ...dentesPadrao(), 17: 'a', 16: 'd', 15: 'x' },
    supra: { ipv: { '14_V_D': 1 }, isg: { '46_L_M': 1 }, frp: {} },
    sub: { ps: { '14_V_D': 3, '14_V_V': 0 }, nic: { '14_V_D': 12 }, ss: { '14_V_D': 1 } },
    icdas: { 14: { O: { s: '2', a: 'a', r: '' }, V: { s: '', a: '', r: 'RC' } } } });
  const v = ida(ex);
  for (const c of ['dentes', 'supra', 'sub', 'icdas', 'naoRealizadas', 'gps', 'peso', 'altura', 'aparelhoOrto', 'dataExame', 'examinador', 'anotador', 'idExame', 'codigoPaciente']) assert.deepEqual(v[c], ex[c], c);
  assert.deepEqual(calcularResumos(v), calcularResumos(ex));
  assert.equal(v.idUsuario, 'Aluno Um');
  assert.equal(v.pacienteNovo, null);
});
test('exameDeLinha mantém seções não realizadas', () => {
  assert.deepEqual(ida(exameDeTeste({ naoRealizadas: { sub: 'recusou' } })).naoRealizadas, { sub: 'recusou' });
});
test('exameDeLinha: sem GPS, sem peso e sem aparelho ficam vazios', () => {
  const v = ida(exameDeTeste({ gps: null, peso: '', altura: '', aparelhoOrto: '' }));
  assert.equal(v.gps, null); assert.equal(v.peso, ''); assert.equal(v.altura, ''); assert.equal(v.aparelhoOrto, '');
});
test('exameDeLinha: valor inválido ou numérico na planilha', () => {
  const l = textoDe(linhaColetas(exameDeTeste(), metaDeTeste()));
  Object.assign(l, { PS_16_V_D: 'abc', PS_16_V_V: 4, PS_16_V_M: '99', ICDAS_16_O: '9', DENTE_17: '', naoRealizadas: '{quebrado' });
  const v = exameDeLinha(l);
  assert.deepEqual(v.sub.ps, { '16_V_V': 4 });
  assert.equal(v.icdas[16], undefined); assert.equal(v.dentes[17], 'p', 'dente com dados e célula DENTE vazia'); assert.deepEqual(v.naoRealizadas, {});
});
test('exameDeLinha: célula 0/1 vazia ou inválida é "sem dado", não zero, e sai do denominador', () => {
  const l = textoDe(linhaColetas(exameDeTeste({ sub: { ps: {}, nic: {}, ss: { '16_V_M': 1 } } }), metaDeTeste()));
  Object.assign(l, { SS_16_V_D: '', SS_16_V_V: 'abc', IPV_16_V_D: '', FRP_16_V_D: 0 });
  const v = exameDeLinha(l);
  assert.deepEqual(v.semDado, { ipv: { '16_V_D': 1 }, isg: {}, frp: {}, ss: { '16_V_D': 1, '16_V_V': 1 } });
  assert.equal(calcularResumos(v).SS_pct, 0.6); // 1 de 166
});
test('exameDeLinha: seção não realizada e dente ausente não contam como sem dado', () => {
  const v = ida(exameDeTeste({ dentes: { ...dentesPadrao(), 17: 'a' }, naoRealizadas: { sub: 'x' } }));
  assert.deepEqual(v.semDado, { ipv: {}, isg: {}, frp: {}, ss: {} });
});
test('exameDeLinha: DENTE inválido sem nenhum dado é não examinável; data inválida fica vazia', () => {
  const l = textoDe(linhaColetas(exameDeTeste({ dentes: { ...dentesPadrao(), 17: 'a' } }), metaDeTeste()));
  l.DENTE_17 = 'z';
  l.dataExame = 'Sat Nov 28 2026 00:00:00 GMT-0300';
  const v = exameDeLinha(l);
  assert.equal(v.dentes[17], 'x');
  assert.equal(v.dataExame, '');
});
