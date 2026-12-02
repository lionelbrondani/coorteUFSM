import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import zlib from 'node:zlib';

const caminho = nome => new URL('../app/icones/' + nome, import.meta.url);
const ler = nome => readFileSync(caminho(nome));
const tamanho = b => { assert.equal(b.toString('ascii', 1, 4), 'PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

// Decodifica um PNG RGBA de 8 bits (o que o gerador grava) em { larg, alt, px(x, y) → [r, g, b, a] }.
function decodificar(b) {
  const [larg, alt] = tamanho(b);
  assert.equal(b[24], 8, 'profundidade 8');
  assert.equal(b[25], 6, 'RGBA');
  const partes = [];
  for (let i = 8; i < b.length;) {
    const n = b.readUInt32BE(i);
    const tipo = b.toString('ascii', i + 4, i + 8);
    if (tipo === 'IDAT') partes.push(b.subarray(i + 8, i + 8 + n));
    i += 12 + n;
  }
  const cru = zlib.inflateSync(Buffer.concat(partes));
  const linha = larg * 4;
  const px = Buffer.alloc(linha * alt);
  for (let y = 0; y < alt; y++) {
    const filtro = cru[y * (linha + 1)];
    for (let x = 0; x < linha; x++) {
      const v = cru[y * (linha + 1) + 1 + x];
      const a = x >= 4 ? px[y * linha + x - 4] : 0;
      const c = y > 0 ? px[(y - 1) * linha + x] : 0;
      const d = x >= 4 && y > 0 ? px[(y - 1) * linha + x - 4] : 0;
      const paeth = () => { const p = a + c - d; const pa = Math.abs(p - a), pb = Math.abs(p - c), pc = Math.abs(p - d); return pa <= pb && pa <= pc ? a : pb <= pc ? c : d; };
      px[y * linha + x] = (v + [0, a, c, (a + c) >> 1, paeth()][filtro]) & 255;
    }
  }
  return { larg, alt, px: (x, y) => [...px.subarray((y * larg + x) * 4, (y * larg + x) * 4 + 4)] };
}

test('ícones nos tamanhos do manifesto', () => {
  assert.deepEqual(tamanho(ler('icone-192.png')), [192, 192]);
  assert.deepEqual(tamanho(ler('icone-512.png')), [512, 512]);
});

test('logo da Coorte em branco, sem fundo, nítida e leve', () => {
  const b = ler('logo-coorte-branca.png');
  const img = decodificar(b);
  assert.ok(img.alt >= 150, `altura ${img.alt}`);
  assert.ok(b.length <= 60 * 1024, `${b.length} bytes`);
  for (const [x, y] of [[0, 0], [img.larg - 1, 0], [0, img.alt - 1], [img.larg - 1, img.alt - 1]]) assert.equal(img.px(x, y)[3], 0, `canto ${x},${y} transparente`);
  let brancos = 0;
  for (let y = 0; y < img.alt; y += 3) for (let x = 0; x < img.larg; x += 3) {
    const [r, g, bb, a] = img.px(x, y);
    if (a > 200) { assert.ok(r > 230 && g > 230 && bb > 230, `pixel opaco não branco em ${x},${y}`); brancos++; }
  }
  assert.ok(brancos > 200, 'tem desenho');
  assert.ok(!existsSync(caminho('logo-coorte.png')), 'a logo antiga, com fundo, saiu');
});

test('logo da UFSM sem fundo e com resolução para telas densas', () => {
  const img = decodificar(ler('logo-ufsm.png'));
  assert.ok(img.alt >= 200, `altura ${img.alt}`);
  assert.equal(img.px(0, 0)[3], 0);
  assert.ok(ler('logo-ufsm.png').length <= 60 * 1024);
});

test('ícone do app: fundo azul-marinho', () => {
  const img = decodificar(ler('icone-192.png'));
  assert.deepEqual(img.px(4, 4).slice(0, 3), [0x1e, 0x4f, 0x8a]);
});

test('sorriso em SVG na cor do texto', () => {
  const svg = ler('sorriso.svg').toString();
  assert.match(svg, /^<svg[^>]+viewBox=/);
  assert.match(svg, /currentColor/);
});

test('manifesto com as cores da Coorte', () => {
  const m = JSON.parse(readFileSync(new URL('../app/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(m.theme_color, '#1e4f8a');
  assert.equal(m.background_color, '#1e4f8a');
});
