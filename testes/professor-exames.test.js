import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filtrarExames, opcoesDe } from '../app/js/telas/professor-exames.js';

const L = [
  { idExame: 'E1', codigoPaciente: 'ABCD-2345', nomePaciente: 'João da Silva', nomeAluno: 'Beto', onda: '2026', dataExame: '2026-11-20', recebidoEm: '1' },
  { idExame: 'E2', codigoPaciente: 'WXYZ-6789', nomePaciente: 'Maria', nomeAluno: 'Carla', onda: '2026', dataExame: '2026-11-25', recebidoEm: '2' },
  { idExame: 'E3', codigoPaciente: 'ABCD-2345', nomePaciente: 'João da Silva', nomeAluno: 'Carla', onda: '2027', dataExame: '2027-05-01', recebidoEm: '3' },
];
const ids = f => filtrarExames(L, { texto: '', onda: '', aluno: '', ...f }).map(e => e.idExame);

test('sem filtro: tudo, do mais recente ao mais antigo', () => assert.deepEqual(ids({}), ['E3', 'E2', 'E1']));
test('nome sem acento e em minúsculas', () => assert.deepEqual(ids({ texto: 'joao' }), ['E3', 'E1']));
test('código parcial', () => assert.deepEqual(ids({ texto: ' wxyz-6 ' }), ['E2']));
test('onda e aluno combinados', () => assert.deepEqual(ids({ onda: '2026', aluno: 'Carla' }), ['E2']));
test('opcoesDe: valores únicos, sem vazios, em ordem', () => assert.deepEqual(opcoesDe([...L, { onda: '' }], 'onda'), ['2026', '2027']));
test('filtrar não muda a lista original', () => { const antes = L.map(e => e.idExame); ids({}); assert.deepEqual(L.map(e => e.idExame), antes); });
