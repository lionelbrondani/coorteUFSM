import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { carregarServidor } from '../tools/carregar-servidor.js';
import { abrirBanco, obter, gravar, listarPorEmail } from '../app/js/db.js';
import { chamar, ErroApi } from '../app/js/api.js';
import {
  derivarSenha, ativarConta, entrarOnline, entrarOffline, contaAtual, sair, exigeSenha,
} from '../app/js/auth.js';
import { CONFIG, CORES } from '../app/js/config.js';

const HORA = 3600 * 1000;
const EMAIL = 'prof@exemplo.com';

function instalarServidor() {
  const s = carregarServidor({ agora: Date.parse('2027-03-10T12:00:00Z') });
  s.chamar('naoExiste', {});
  globalThis.fetch = async (url, opts) => {
    const { acao, dados, token } = JSON.parse(opts.body);
    const resp = s.chamar(acao, dados, token);
    return { ok: true, status: 200, text: async () => JSON.stringify(resp) };
  };
  return s;
}

async function contaAtivada(senha = 'senha-certa') {
  const s = instalarServidor();
  const codigo = s.avaliar(`criarPrimeiroProfessor(${JSON.stringify(EMAIL)}, 'Profa. Ana')`);
  return ativarConta(' Prof@Exemplo.com ', codigo, senha);
}

beforeEach(async () => {
  const db = await abrirBanco();
  for (const nome of ['contas', 'rascunhos', 'fila', 'cache']) {
    await new Promise((res, rej) => {
      const t = db.transaction(nome, 'readwrite');
      t.objectStore(nome).clear();
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  }
});

test('config: cores de FRP e SS e url local', () => {
  assert.equal(CORES.frp, '#7048e8');
  assert.equal(CORES.ss, '#e03131');
  assert.equal(CONFIG.urlApi, '/api');
  assert.equal(CONFIG.horasBloqueio, 12);
});

test('ativar online, depois entrarOffline com a mesma senha funciona e com outra lança SENHA_OFFLINE', async () => {
  const conta = await contaAtivada();
  assert.equal(conta.email, EMAIL);
  assert.equal(conta.perfil, 'professor');
  assert.equal(conta.precisaLogin, false);
  assert.equal(conta.desativado, false);
  assert.equal((await contaAtual()).email, EMAIL);
  await sair();
  assert.equal(await contaAtual(), null);

  const ok = await entrarOffline(EMAIL.toUpperCase(), 'senha-certa');
  assert.equal(ok.email, EMAIL);
  assert.equal((await contaAtual()).email, EMAIL);
  await assert.rejects(entrarOffline(EMAIL, 'outra'), { message: 'SENHA_OFFLINE' });
  await assert.rejects(entrarOffline('ninguem@exemplo.com', 'x'), { message: 'SENHA_OFFLINE' });
});

test('entrarOnline renova o token e limpa precisaLogin', async () => {
  const conta = await contaAtivada();
  await gravar('contas', { ...conta, precisaLogin: true, token: 'velho' });
  const nova = await entrarOnline(EMAIL, 'senha-certa');
  assert.equal(nova.precisaLogin, false);
  assert.equal(nova.token.length, 64);
  assert.equal((await obter('contas', EMAIL)).token, nova.token);
});

test('exigeSenha: falso com 11 h e verdadeiro com 13 h', () => {
  const t = Date.parse('2027-03-10T00:00:00Z');
  const conta = { ultimoUso: t };
  assert.equal(exigeSenha(conta, t + 11 * HORA), false);
  assert.equal(exigeSenha(conta, t + 13 * HORA), true);
});

test('chamar com fetch que rejeita lança ErroApi REDE não definitivo', async () => {
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(chamar('login', {}), e => {
    assert.ok(e instanceof ErroApi);
    assert.equal(e.codigo, 'REDE');
    assert.equal(e.definitivo, false);
    return true;
  });
});

test('chamar: resposta que não é JSON ou status não 2xx viram REDE', async () => {
  globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => '<html>Entrar</html>' });
  await assert.rejects(chamar('x', {}), { codigo: 'REDE', definitivo: false, mensagem: 'Sem resposta válida do servidor.' });
  globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => '{}' });
  await assert.rejects(chamar('x', {}), { codigo: 'REDE', definitivo: false });
});

test('chamar: erro do servidor mantém codigo, mensagem e definitivo', async () => {
  instalarServidor();
  await assert.rejects(chamar('login', { email: 'a@b.com', senhaDerivada: 'x' }), e => {
    assert.ok(e instanceof ErroApi);
    assert.equal(typeof e.codigo, 'string');
    assert.equal(typeof e.definitivo, 'boolean');
    assert.notEqual(e.codigo, 'REDE');
    return true;
  });
});

test('sair() mantém o registro em fila e os rascunhos', async () => {
  await contaAtivada();
  await gravar('fila', { idEnvio: 'e1', email: EMAIL });
  await gravar('rascunhos', { idExame: 'r1', email: EMAIL });
  await sair();
  assert.equal((await obter('fila', 'e1')).idEnvio, 'e1');
  assert.equal((await listarPorEmail('fila', EMAIL)).length, 1);
  assert.equal((await listarPorEmail('rascunhos', EMAIL)).length, 1);
});

test('a senha derivada nunca é gravada no IndexedDB', async () => {
  const conta = await contaAtivada('minha-senha');
  const derivada = await derivarSenha(EMAIL, 'minha-senha');
  assert.match(derivada, /^[0-9a-f]{64}$/);
  assert.match(conta.salLocal, /^[0-9a-f]{32}$/);
  const db = await abrirBanco();
  const todos = await new Promise((res, rej) => {
    const r = db.transaction('contas').objectStore('contas').getAll();
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const texto = JSON.stringify(todos);
  assert.ok(!texto.includes(derivada));
  assert.ok(!texto.includes('minha-senha'));
});

test('gravar rejeita quando a gravação falha', async () => {
  await assert.rejects(gravar('contas', { semEmail: true }));
});
