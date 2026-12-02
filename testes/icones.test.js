import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { icone, NOMES_ICONES } from '../app/js/icones.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const index = readFileSync(path.join(raiz, 'app', 'index.html'), 'utf8');

function arquivosJs(pasta) {
  return readdirSync(pasta).flatMap(n => {
    const p = path.join(pasta, n);
    if (statSync(p).isDirectory()) return n === 'lib' ? [] : arquivosJs(p);
    return n.endsWith('.js') ? [p] : [];
  });
}

test('icone() usa o símbolo do conjunto e fica escondido do leitor de tela', () => {
  const html = icone('mais');
  assert.match(html, /href="#i-mais"/);
  assert.match(html, /aria-hidden="true"/);
  assert.match(icone('seta', 'grande'), /class="ic grande"/);
});

test('todo ícone da lista existe no index.html', () => {
  for (const nome of NOMES_ICONES) assert.match(index, new RegExp(`<symbol id="i-${nome}"`), nome);
});

test('todo icone() usado nas telas está na lista', () => {
  const usados = new Set();
  for (const f of arquivosJs(path.join(raiz, 'app', 'js'))) {
    for (const m of readFileSync(f, 'utf8').matchAll(/icone\('([a-z-]+)'/g)) usados.add(m[1]);
  }
  for (const nome of usados) assert.ok(NOMES_ICONES.includes(nome), `ícone sem desenho: ${nome}`);
});

test('topo: as logos são um link para o início, com as logos novas', () => {
  assert.match(index, /<a [^>]*id="topo-marca"[^>]*aria-label="Ir para o início"/);
  assert.match(index, /logo-coorte-branca\.png" alt="Coorte de Adolescentes"/);
  assert.match(index, /logo-ufsm\.png" alt="Universidade Federal de Santa Maria"/);
  assert.match(index, /<meta name="theme-color" content="#1e4f8a">/);
});

test('sorriso() é o mesmo desenho de icones/sorriso.svg', async () => {
  const { sorriso } = await import('../app/js/icones.js');
  assert.equal(sorriso(), readFileSync(path.join(raiz, 'app', 'icones', 'sorriso.svg'), 'utf8').trim());
});
