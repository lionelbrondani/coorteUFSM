// Gera as logos e os ícones do app a partir das imagens de ref/ (precisa do Microsoft Edge).
// Uso: node tools/gerar-logos.js [logo-com-nome.png] [ufsm.png]
//  - logo-coorte-branca.png: a "logo com nome" sem o fundo azul-marinho (texto e sorriso brancos), ampliada e suavizada.
//  - logo-ufsm.png: o brasão da UFSM (já sem fundo), recortado e reduzido.
//  - icone-192/512.png: sorriso branco (sorriso.svg) sobre quadrado azul-marinho.
// Se chegar uma exportação maior da logo com nome, passe o arquivo no primeiro argumento e rode de novo.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright-core';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pasta = path.join(raiz, 'app', 'icones');
const png = arquivo => 'data:image/png;base64,' + readFileSync(arquivo).toString('base64');
const MARINHO = [0x1e, 0x4f, 0x8a];
const ALTURA_COORTE = 180; // px: o topo mostra com cerca de 50 px de altura (telas até 3x)
const ALTURA_UFSM = 240;

// Sorriso redesenhado a partir de ref/apenas a logo.png: arco de meia-volta com pontas retas e o ponto sobre a ponta direita.
const SORRISO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 0 102 71" fill="none">'
  + '<path d="M5 19.4a45 45 0 0 0 90 0" stroke="currentColor" stroke-width="10"/>'
  + '<circle cx="95" cy="5.8" r="5.8" fill="currentColor"/></svg>';

const comNome = process.argv[2] || path.join(raiz, 'ref', 'logo com nome.png');
const ufsm = process.argv[3] || path.join(raiz, 'ref', 'ufsm png.png');

const navegador = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const pagina = await navegador.newPage();
  const saida = await pagina.evaluate(async ({ comNome, ufsm, sorriso, MARINHO, ALTURA_COORTE, ALTURA_UFSM }) => {
    const tela = (l, a) => { const c = document.createElement('canvas'); c.width = l; c.height = a; return c; };
    const ctx = c => c.getContext('2d', { willReadFrequently: true });
    async function carregar(url) {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = tela(img.naturalWidth, img.naturalHeight);
      ctx(c).drawImage(img, 0, 0, c.width, c.height);
      return c;
    }
    // Recorta ao desenho (alfa > 8), com 2 px de folga.
    function recortar(c) {
      const { data } = ctx(c).getImageData(0, 0, c.width, c.height);
      let [x1, y1, x2, y2] = [c.width, c.height, -1, -1];
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        if (data[(y * c.width + x) * 4 + 3] > 8) { x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
      }
      const f = 2;
      const r = tela(x2 - x1 + 1 + 2 * f, y2 - y1 + 1 + 2 * f);
      ctx(r).drawImage(c, f - x1, f - y1);
      return r;
    }
    function reduzir(c, alt) {
      const larg = Math.round(c.width * alt / c.height);
      // Reduções grandes em etapas de no máximo metade, para não serrilhar.
      let atual = c;
      while (atual.height / 2 > alt) {
        const m = tela(Math.round(atual.width / 2), Math.round(atual.height / 2));
        const g = ctx(m); g.imageSmoothingQuality = 'high'; g.drawImage(atual, 0, 0, m.width, m.height);
        atual = m;
      }
      const r = tela(larg, alt);
      const g = ctx(r); g.imageSmoothingQuality = 'high'; g.drawImage(atual, 0, 0, larg, alt);
      return r;
    }
    const base64 = c => c.toDataURL('image/png').split(',')[1];

    // Coorte: cobertura do branco sobre o azul-marinho vira o alfa; a cor fica branca.
    const original = await carregar(comNome);
    const { data } = ctx(original).getImageData(0, 0, original.width, original.height);
    const total = (255 - MARINHO[0]) + (255 - MARINHO[1]) + (255 - MARINHO[2]);
    const mascara = tela(original.width, original.height);
    const im = ctx(mascara).createImageData(original.width, original.height);
    for (let i = 0; i < data.length; i += 4) {
      const t = ((data[i] - MARINHO[0]) + (data[i + 1] - MARINHO[1]) + (data[i + 2] - MARINHO[2])) / total;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
      im.data[i + 3] = Math.round(Math.min(1, Math.max(0, t)) * 255);
    }
    ctx(mascara).putImageData(im, 0, 0);
    const recortada = recortar(mascara);
    // Amplia 4x, firma a borda (curva suave no alfa) e reduz à altura final: borda nítida sem serrilhado.
    const grande = tela(recortada.width * 4, recortada.height * 4);
    const gg = ctx(grande); gg.imageSmoothingQuality = 'high'; gg.drawImage(recortada, 0, 0, grande.width, grande.height);
    const gd = gg.getImageData(0, 0, grande.width, grande.height);
    for (let i = 3; i < gd.data.length; i += 4) {
      const t = Math.min(1, Math.max(0, (gd.data[i] / 255 - 0.15) / 0.7));
      gd.data[i] = Math.round(t * t * (3 - 2 * t) * 255);
    }
    gg.putImageData(gd, 0, 0);
    const coorte = reduzir(grande, ALTURA_COORTE);

    const brasao = reduzir(recortar(await carregar(ufsm)), ALTURA_UFSM);

    async function icone(lado) {
      const c = tela(lado, lado);
      const g = ctx(c);
      g.fillStyle = `rgb(${MARINHO.join(',')})`;
      g.fillRect(0, 0, lado, lado);
      const img = new Image();
      img.src = 'data:image/svg+xml;base64,' + btoa(sorriso.replace(/currentColor/g, '#ffffff'));
      await img.decode();
      const larg = lado * 0.62;
      const alt = larg * 71 / 102;
      g.drawImage(img, (lado - larg) / 2, (lado - alt) / 2 + lado * 0.03, larg, alt);
      return c;
    }
    return {
      'logo-coorte-branca.png': base64(coorte),
      'logo-ufsm.png': base64(brasao),
      'icone-192.png': base64(await icone(192)),
      'icone-512.png': base64(await icone(512)),
    };
  }, { comNome: png(comNome), ufsm: png(ufsm), sorriso: SORRISO, MARINHO, ALTURA_COORTE, ALTURA_UFSM });
  for (const [nome, dados] of Object.entries(saida)) {
    writeFileSync(path.join(pasta, nome), Buffer.from(dados, 'base64'));
    console.log(nome, Buffer.from(dados, 'base64').length, 'bytes');
  }
  writeFileSync(path.join(pasta, 'sorriso.svg'), SORRISO + '\n');
  rmSync(path.join(pasta, 'logo-coorte.png'), { force: true });
} finally {
  await navegador.close();
}
