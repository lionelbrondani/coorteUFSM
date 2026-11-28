// Garante que o service worker pré-armazena exatamente os arquivos de app/ (senão o app não abre offline).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../app/js/config.js';

const pastaApp = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const fonte = readFileSync(path.join(pastaApp, 'sw.js'), 'utf8');

function listados() {
  const m = fonte.match(/const ARQUIVOS = (\[[\s\S]*?\]);/);
  assert.ok(m, 'ARQUIVOS não encontrado em sw.js');
  return JSON.parse(m[1].replace(/'/g, '"').replace(/,\s*\]$/, ']'));
}

function todos(pasta, prefixo = '') {
  return readdirSync(pasta, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? todos(path.join(pasta, e.name), prefixo + e.name + '/') : [prefixo + e.name]);
}

test('ARQUIVOS lista todo arquivo de app/ (exceto sw.js) e só arquivos que existem', () => {
  const lista = listados().map(a => a.replace(/^\.\//, ''))
    .map(a => (a === '' ? 'index.html' : a));
  const reais = todos(pastaApp).filter(a => a !== 'sw.js');
  const faltando = reais.filter(a => !lista.includes(a));
  const sobrando = lista.filter(a => !existsSync(path.join(pastaApp, a)));
  assert.deepEqual(faltando, [], 'faltam no pré-cache');
  assert.deepEqual(sobrando, [], 'listados mas inexistentes');
});

test('VERSAO do sw.js é a CONFIG.versao', () => {
  const m = fonte.match(/const VERSAO = '([^']+)'/);
  assert.ok(m, 'VERSAO não encontrada');
  assert.equal(m[1], CONFIG.versao);
});
