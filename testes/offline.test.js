import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prontoOffline } from '../app/js/offline.js';

const cofre = (nome, guardados) => ({
  has: async n => n === nome,
  open: async () => ({ match: async k => (guardados.includes(k) ? {} : undefined) }),
});
const ativo = { state: 'activated' };

test('pronto: service worker ativo e a versão atual guardada', async () => {
  assert.equal(await prontoOffline({ caches: cofre('coorte-1.1.0', ['index.html']), controlador: ativo, versao: '1.1.0' }), true);
});
test('não pronto: sem controlador, ainda ativando, sem cache da versão ou sem a página', async () => {
  const c = cofre('coorte-1.1.0', ['index.html']);
  assert.equal(await prontoOffline({ caches: c, controlador: null, versao: '1.1.0' }), false);
  assert.equal(await prontoOffline({ caches: c, controlador: { state: 'activating' }, versao: '1.1.0' }), false);
  assert.equal(await prontoOffline({ caches: cofre('coorte-1.0.1', ['index.html']), controlador: ativo, versao: '1.1.0' }), false);
  assert.equal(await prontoOffline({ caches: cofre('coorte-1.1.0', []), controlador: ativo, versao: '1.1.0' }), false);
});
test('navegador sem suporte ou que bloqueia o cache: não pronto, sem lançar', async () => {
  assert.equal(await prontoOffline({ caches: undefined, controlador: ativo, versao: '1.1.0' }), false);
  assert.equal(await prontoOffline({ caches: { has: async () => { throw new Error('bloqueado'); } }, controlador: ativo, versao: '1.1.0' }), false);
});
