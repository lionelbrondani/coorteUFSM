// Gera app/icones/icone-192.png e icone-512.png (marca geométrica neutra) sem dependências.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const AZUL = [10, 92, 138];
const BRANCO = [255, 255, 255];

const tabelaCrc = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = tabelaCrc[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloco(tipo, dados) {
  const t = Buffer.from(tipo, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(dados.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, dados])));
  return Buffer.concat([len, t, dados, crc]);
}

// Fundo azul; anel branco; ponto branco central. Cobertura com 4x4 amostras por pixel.
function cor(x, y, n) {
  const c = n / 2, d = Math.hypot(x - c, y - c) / n;
  if (d < 0.17 || (d > 0.28 && d < 0.38)) return BRANCO;
  return AZUL;
}

export function criarPng(n) {
  const linhas = [];
  for (let y = 0; y < n; y++) {
    const linha = Buffer.alloc(1 + n * 3);
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const [cr, cg, cb] = cor(x + (i + .5) / 4, y + (j + .5) / 4, n);
        r += cr; g += cg; b += cb;
      }
      linha[1 + x * 3] = Math.round(r / 16); linha[2 + x * 3] = Math.round(g / 16); linha[3 + x * 3] = Math.round(b / 16);
    }
    linhas.push(linha);
  }
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(n, 0); cab.writeUInt32BE(n, 4); cab[8] = 8; cab[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cab), bloco('IDAT', deflateSync(Buffer.concat(linhas))), bloco('IEND', Buffer.alloc(0)),
  ]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pasta = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'app', 'icones');
  mkdirSync(pasta, { recursive: true });
  for (const n of [192, 512]) writeFileSync(path.join(pasta, `icone-${n}.png`), criarPng(n));
  console.log('Ícones gerados em', pasta);
}
