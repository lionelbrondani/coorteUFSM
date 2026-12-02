import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidirAposSincronizar, textoBannerSessao, precisaAvisoIos } from '../app/js/roteamento.js';

test('sessão vencida, entrada offline → fica no app com banner (sem laço de login)', () => {
  assert.equal(decidirAposSincronizar({ precisaLogin: true, online: false, telaAtual: 'inicio' }), 'banner');
  assert.equal(decidirAposSincronizar({ precisaLogin: true, online: false, telaAtual: null }), 'banner');
});

test('sessão vencida com internet: leva ao login uma vez, fora do exame', () => {
  assert.equal(decidirAposSincronizar({ precisaLogin: true, online: true, telaAtual: 'inicio' }), 'login');
  assert.equal(decidirAposSincronizar({ precisaLogin: true, online: true, telaAtual: 'inicio', jaCobrou: true }), 'banner');
});

test('nunca tira o aluno de um exame aberto', () => {
  assert.equal(decidirAposSincronizar({ precisaLogin: true, online: true, telaAtual: 'exame' }), 'banner');
  assert.equal(decidirAposSincronizar({ precisaLogin: true, online: false, telaAtual: 'exame' }), 'banner');
});

test('sem sessão vencida ou já na tela de login → nada', () => {
  assert.equal(decidirAposSincronizar({ precisaLogin: false, online: true, telaAtual: 'inicio' }), 'nada');
  assert.equal(decidirAposSincronizar({ precisaLogin: true, online: true, telaAtual: 'login' }), 'nada');
});

test('texto do banner conta os exames guardados', () => {
  assert.match(textoBannerSessao(3), /enviar os 3 exames guardados/);
  assert.match(textoBannerSessao(1), /o exame guardado/);
  assert.match(textoBannerSessao(0), /sessão venceu/);
});

test('aviso do iOS só em iPhone/iPad fora do app instalado', () => {
  const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' };
  assert.equal(precisaAvisoIos(iphone), true);
  assert.equal(precisaAvisoIos({ ...iphone, standaloneNav: true }), false);
  assert.equal(precisaAvisoIos({ ...iphone, standaloneCss: true }), false);
  assert.equal(precisaAvisoIos({ userAgent: 'Mozilla/5.0 (Linux; Android 14)' }), false);
  assert.equal(precisaAvisoIos({ userAgent: 'Mozilla/5.0 (Macintosh)', plataforma: 'MacIntel', maxTouchPoints: 5 }), true);
  assert.equal(precisaAvisoIos({ userAgent: 'Mozilla/5.0 (Macintosh)', plataforma: 'MacIntel', maxTouchPoints: 0 }), false);
});

test('I4: texto de confirmação ao sair com exames na fila', async () => {
  const { textoConfirmarSaida } = await import('../app/js/telas/inicio.js');
  assert.equal(textoConfirmarSaida(2), 'Há 2 exames aguardando envio neste aparelho. Eles continuam guardados e serão enviados quando você (ou esta conta) entrar de novo com internet. Sair mesmo assim?');
  assert.match(textoConfirmarSaida(1), /^Há 1 exame aguardando envio/);
});

test('logo do topo: sem conta não navega; com conta vai ao início, inclusive de dentro do exame', async () => {
  const { destinoDaLogo } = await import('../app/js/roteamento.js');
  assert.equal(destinoDaLogo({ temConta: false, tela: 'login', enviando: false }), null);
  assert.equal(destinoDaLogo({ temConta: true, tela: 'exame', enviando: false }), 'inicio');
  assert.equal(destinoDaLogo({ temConta: true, tela: 'inicio', enviando: false }), 'inicio');
  assert.equal(destinoDaLogo({ temConta: true, tela: 'professor-usuarios', enviando: false }), 'inicio');
});

test('logo do topo: durante o envio do exame não navega', async () => {
  const { destinoDaLogo } = await import('../app/js/roteamento.js');
  assert.equal(destinoDaLogo({ temConta: true, tela: 'exame', enviando: true }), null);
});

test('textoConfirmarExclusao: diz de quem é o exame e que não tem volta', async () => {
  const { textoConfirmarExclusao } = await import('../app/js/telas/inicio.js');
  assert.equal(textoConfirmarExclusao('ABCD-2345'), 'Excluir o exame em andamento de ABCD-2345? Tudo o que foi lançado nele será apagado deste aparelho e não poderá ser recuperado.');
  assert.match(textoConfirmarExclusao(''), /^Excluir o exame em andamento de paciente não escolhido\?/);
});
