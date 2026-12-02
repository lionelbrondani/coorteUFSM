import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contagensDoPainel } from '../app/js/telas/professor-comum.js';

test('contagensDoPainel: exames, alunos ativos e pacientes; lista ausente vira —', () => {
  const usuarios = [{ perfil: 'aluno', ativo: 1 }, { perfil: 'aluno', ativo: 0 }, { perfil: 'professor', ativo: 1 }, { perfil: 'aluno', ativo: '1' }];
  assert.deepEqual(contagensDoPainel({ exames: [1, 2], usuarios, pacientes: null }), { exames: '2', alunos: '2', pacientes: '—' });
});

test('contagensDoPainel: tudo ausente (sem internet ou nunca sincronizou)', () => {
  assert.deepEqual(contagensDoPainel({ exames: null, usuarios: null, pacientes: null }), { exames: '—', alunos: '—', pacientes: '—' });
});

test('contagensDoPainel: listas vazias mostram zero', () => {
  assert.deepEqual(contagensDoPainel({ exames: [], usuarios: [], pacientes: [] }), { exames: '0', alunos: '0', pacientes: '0' });
});
