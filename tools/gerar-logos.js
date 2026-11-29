// Gera as logos e os ícones do app: a da Coorte sai do cabeçalho da ficha; a da UFSM, de um PNG em alta resolução.
// Uso: node tools/gerar-logos.js [logo-coorte-original.png]   (precisa do Microsoft Edge)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import path from 'node:path';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { chromium } from 'playwright-core';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pasta = path.join(raiz, 'app', 'icones');
const png = arquivo => 'data:image/png;base64,' + readFileSync(arquivo).toString('base64');

// A imagem da Coorte no PDF: 276 × 239 px, RGB.
async function coorteDaFicha() {
  const pdf = await PDFDocument.load(readFileSync(path.join(raiz, 'app', 'ficha', 'ficha-2026.pdf')));
  for (const [, o] of pdf.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream) || o.dict.get(PDFName.of('Subtype')) !== PDFName.of('Image')) continue;
    if (String(o.dict.get(PDFName.of('Width'))) === '276') return { larg: 276, alt: 239, rgb: zlib.inflateSync(o.contents).toString('base64') };
  }
  throw new Error('Logo da Coorte não encontrada na ficha.');
}

const coorte = process.argv[2] ? { url: png(process.argv[2]) } : await coorteDaFicha();
const ufsm = { url: png(path.join(raiz, 'ref', 'Ficha PED', 'assets', 'logo-ufsm.png')) };

const navegador = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const pagina = await navegador.newPage();
  const saida = await pagina.evaluate(async ({ coorte, ufsm }) => {
    const tela = (l, a) => { const c = document.createElement('canvas'); c.width = l; c.height = a; return c; };
    async function carregar(f) {
      if (f.rgb) {
        const bytes = Uint8Array.from(atob(f.rgb), c => c.charCodeAt(0));
        const c = tela(f.larg, f.alt);
        const dados = c.getContext('2d').createImageData(f.larg, f.alt);
        for (let i = 0; i < f.larg * f.alt; i++) {
          for (let k = 0; k < 3; k++) dados.data[i * 4 + k] = bytes[i * 3 + k];
          dados.data[i * 4 + 3] = 255;
        }
        c.getContext('2d').putImageData(dados, 0, 0);
        return c;
      }
      const img = new Image();
      img.src = f.url;
      await img.decode();
      const c = tela(img.naturalWidth, img.naturalHeight);
      c.getContext('2d').drawImage(img, 0, 0);
      return c;
    }
    // Recorta as margens brancas ou transparentes.
    function recortar(c) {
      const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      let [x1, y1, x2, y2] = [c.width, c.height, 0, 0];
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        if (data[i + 3] > 20 && Math.min(data[i], data[i + 1], data[i + 2]) < 245) { x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
      }
      const r = tela(x2 - x1 + 1, y2 - y1 + 1);
      r.getContext('2d').drawImage(c, -x1, -y1);
      return r;
    }
    function desenhar(origem, larg, alt, margem, fundo) {
      const c = tela(larg, alt);
      const g = c.getContext('2d');
      if (fundo) { g.fillStyle = fundo; g.fillRect(0, 0, larg, alt); }
      g.imageSmoothingQuality = 'high';
      const escala = Math.min((larg - 2 * margem) / origem.width, (alt - 2 * margem) / origem.height);
      const [l, a] = [origem.width * escala, origem.height * escala];
      g.drawImage(origem, (larg - l) / 2, (alt - a) / 2, l, a);
      return c.toDataURL('image/png').split(',')[1];
    }
    const C = recortar(await carregar(coorte));
    const U = recortar(await carregar(ufsm));
    const altura = (o, a) => Math.round(o.width * a / o.height);
    const aC = Math.min(200, Math.max(C.height, 92));
    return {
      'logo-coorte.png': desenhar(C, altura(C, aC), aC, 0, '#fff'),
      'logo-ufsm.png': desenhar(U, altura(U, 220), 220, 0, null),
      'icone-192.png': desenhar(C, 192, 192, 12, '#fff'),
      'icone-512.png': desenhar(C, 512, 512, 32, '#fff'),
    };
  }, { coorte, ufsm });
  for (const [nome, dados] of Object.entries(saida)) {
    writeFileSync(path.join(pasta, nome), Buffer.from(dados, 'base64'));
    console.log(nome, Buffer.from(dados, 'base64').length, 'bytes');
  }
} finally {
  await navegador.close();
}
