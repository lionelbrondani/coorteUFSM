import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dentesPadrao, sequenciaPeriograma, sequenciaQuadrante } from '../app/js/esquema.js';
import {
  TODOS, VISTAS, lerVista, dentesDaVista, faixasDaVista, arcadasDaVista, sequenciaDaVista, quadranteCompleto,
  vistasCompletasSub, vistaInicialSub, vistaGuardada, guardarVista, seletorQuadrantesHtml,
} from '../app/js/quadrantes.js';
import { exameDeTeste } from './apoio.js';

// PS e NIC em todos os sítios examináveis do quadrante (SS vazio é "sem sangramento").
function preencher(exame, q) {
  sequenciaQuadrante(exame.dentes, q).forEach(s => { exame.sub.ps[s.chave] = 2; exame.sub.nic[s.chave] = 1; });
}

test('vistas: 4 quadrantes e boca toda; lerVista converte o data-quadrante', () => {
  assert.equal(TODOS, 'todos');
  assert.deepEqual(VISTAS, [1, 2, 3, 4, 'todos']);
  assert.equal(lerVista('todos'), 'todos');
  assert.equal(lerVista('3'), 3);
});

test('dentesDaVista: quadrante ou os 28', () => {
  assert.deepEqual(dentesDaVista(2), [21, 22, 23, 24, 25, 26, 27]);
  assert.equal(dentesDaVista(TODOS).length, 28);
});

test('faixasDaVista: boca toda com as 4 faixas de hoje; quadrante com vestibular e face interna', () => {
  const todas = faixasDaVista(TODOS);
  assert.deepEqual(todas.map(f => f.titulo), ['Superior · vestibular', 'Superior · palatina', 'Inferior · vestibular', 'Inferior · lingual']);
  assert.deepEqual(todas[2].metades, [[47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37]]);
  assert.deepEqual(faixasDaVista(3)[1], { titulo: 'Quadrante 3 · lingual', face: 'L', metades: [[31, 32, 33, 34, 35, 36, 37]] });
  assert.deepEqual(faixasDaVista(1).map(f => [f.titulo, f.face]), [['Quadrante 1 · vestibular', 'V'], ['Quadrante 1 · palatina', 'P']]);
});

test('arcadasDaVista: Superior e Inferior na boca toda; Quadrante N num quadrante', () => {
  assert.deepEqual(arcadasDaVista(TODOS).map(a => a.titulo), ['Superior', 'Inferior']);
  assert.deepEqual(arcadasDaVista(4), [{ titulo: 'Quadrante 4', metades: [[47, 46, 45, 44, 43, 42, 41]] }]);
});

test('sequenciaDaVista: boca toda é a ordem de hoje', () => {
  const d = dentesPadrao();
  assert.deepEqual(sequenciaDaVista(d, TODOS), sequenciaPeriograma(d));
  assert.deepEqual(sequenciaDaVista(d, 2), sequenciaQuadrante(d, 2));
});

test('quadranteCompleto: PS e NIC em todos os sítios examináveis; sem dentes examináveis conta como completo', () => {
  const e = exameDeTeste();
  preencher(e, 1);
  assert.equal(quadranteCompleto(e, 1), true);
  delete e.sub.nic['11_P_M'];
  assert.equal(quadranteCompleto(e, 1), false, 'um NIC faltando');
  assert.equal(quadranteCompleto(e, 2), false);
  [21, 22, 23, 24, 25, 26, 27].forEach(d => { e.dentes[d] = 'a'; });
  assert.equal(quadranteCompleto(e, 2), true, 'quadrante todo ausente');
});

test('vistaInicialSub e vistasCompletasSub', () => {
  const e = exameDeTeste();
  assert.equal(vistaInicialSub(e), 1);
  preencher(e, 1);
  assert.equal(vistaInicialSub(e), 2);
  assert.deepEqual([...vistasCompletasSub(e)], [1]);
  [2, 3, 4].forEach(q => preencher(e, q));
  assert.equal(vistaInicialSub(e), 1, 'tudo completo volta ao Q1');
  assert.deepEqual([...vistasCompletasSub(e)].sort(), [1, 2, 3, 4, 'todos'].sort());
});

test('vista guardada por aba e por exame', () => {
  guardarVista('sub', 'E1', 3);
  assert.equal(vistaGuardada('sub', 'E1'), 3);
  assert.equal(vistaGuardada('supra', 'E1'), undefined);
  assert.equal(vistaGuardada('sub', 'E2'), undefined);
});

test('seletorQuadrantesHtml: 5 botões, o escolhido marcado e ✓ nos completos', () => {
  const html = seletorQuadrantesHtml(2, new Set([1]));
  assert.equal((html.match(/data-quadrante="/g) || []).length, 5);
  assert.match(html, /class="botao-quadrante ativo" data-quadrante="2" aria-checked="true"/);
  assert.match(html, /data-quadrante="1" aria-checked="false"><b>Q1<\/b><small>17–11<\/small><span class="ok" aria-label="completo">✓<\/span>/);
  assert.equal((html.match(/✓/g) || []).length, 1);
  assert.match(html, /47–41/);
  assert.match(html, /data-quadrante="todos"[^>]*><b>Boca toda<\/b>/);
  assert.match(html, /role="radiogroup" aria-label="Quadrante"/);
});
