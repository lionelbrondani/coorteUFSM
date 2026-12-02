import { test } from 'node:test';
import assert from 'node:assert/strict';
import { instalarGuardaVoltar } from '../app/js/voltar.js';

// Janela e histórico falsos: registram ouvintes e as entradas criadas.
function montar({ visivel = () => true, estadoInicial = null } = {}) {
  const ouvintes = {};
  const janela = {
    addEventListener(tipo, fn) { (ouvintes[tipo] = ouvintes[tipo] || []).push(fn); },
    removeEventListener(tipo, fn) { ouvintes[tipo] = (ouvintes[tipo] || []).filter(f => f !== fn); },
  };
  const disparar = (tipo, evento = {}) => (ouvintes[tipo] || []).forEach(fn => fn(evento));
  const ordem = [];
  const historico = {
    entradas: [],
    state: estadoInicial,
    pushState(estado) { this.entradas.push(estado); ordem.push('push'); },
    back() { ordem.push('back'); },
  };
  const dialogos = [];
  const guarda = instalarGuardaVoltar({
    janela, historico, visivel,
    mostrarDialogo: acoes => dialogos.push(acoes),
    aoSair: async () => { ordem.push('aoSair'); },
    esperar: async () => {},
  });
  return { janela, disparar, historico, dialogos, ordem, guarda };
}

test('sem toque não cria a guarda; o primeiro toque cria uma só', () => {
  const { disparar, historico } = montar();
  assert.equal(historico.entradas.length, 0);
  disparar('pointerdown');
  disparar('pointerdown');
  disparar('keydown');
  assert.deepEqual(historico.entradas, [{ coorteGuarda: true }]);
});

test('voltar depois da guarda abre o diálogo uma vez; antes da guarda, não', () => {
  const { disparar, dialogos } = montar();
  disparar('popstate', { state: null });
  assert.equal(dialogos.length, 0, 'sem guarda, o voltar é do navegador');
  disparar('pointerdown');
  disparar('popstate', { state: null });
  assert.equal(dialogos.length, 1);
});

test('popstate que chega na própria guarda (avançar) não abre o diálogo', () => {
  const { disparar, dialogos } = montar();
  disparar('pointerdown');
  disparar('popstate', { state: { coorteGuarda: true } });
  assert.equal(dialogos.length, 0);
});

test('com o diálogo aberto, toque não cria guarda e um segundo voltar não abre outro diálogo', () => {
  const { disparar, dialogos, historico } = montar();
  disparar('pointerdown');
  disparar('popstate', { state: null });
  disparar('pointerdown'); // toque no próprio diálogo
  assert.equal(historico.entradas.length, 1, 'nenhuma guarda nova');
  disparar('popstate', { state: null });
  assert.equal(dialogos.length, 1);
});

test('Ficar recria a guarda', () => {
  const { disparar, dialogos, historico } = montar();
  disparar('pointerdown');
  disparar('popstate', { state: null });
  dialogos[0].ficar();
  assert.equal(historico.entradas.length, 2);
  disparar('popstate', { state: null });
  assert.equal(dialogos.length, 2, 'o voltar seguinte pergunta de novo');
});

test('Sair grava antes de voltar; página ainda visível devolve ainda-aqui e não recria a guarda', async () => {
  const { disparar, dialogos, historico, ordem } = montar({ visivel: () => true });
  disparar('pointerdown');
  disparar('popstate', { state: null });
  const r = await dialogos[0].sair();
  assert.equal(r, 'ainda-aqui');
  assert.deepEqual(ordem.slice(-2), ['aoSair', 'back']);
  disparar('pointerdown');
  assert.equal(historico.entradas.length, 1, 'depois de Sair, tocar não cria guarda');
});

test('Sair com a página escondida devolve saiu', async () => {
  const { disparar, dialogos } = montar({ visivel: () => false });
  disparar('pointerdown');
  disparar('popstate', { state: null });
  assert.equal(await dialogos[0].sair(), 'saiu');
});

test('desligar tira os ouvintes', () => {
  const { disparar, historico, guarda } = montar();
  guarda.desligar();
  disparar('pointerdown');
  assert.equal(historico.entradas.length, 0);
});

test('página recarregada em cima da guarda: não cria outra e o primeiro voltar já pergunta', () => {
  const { disparar, historico, dialogos } = montar({ estadoInicial: { coorteGuarda: true } });
  disparar('pointerdown');
  assert.equal(historico.entradas.length, 0, 'a guarda de antes do recarregamento continua valendo');
  disparar('popstate', { state: null });
  assert.equal(dialogos.length, 1);
});
