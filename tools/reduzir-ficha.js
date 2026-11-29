// Reduz o PDF da ficha sem mudar a aparência: imagens RGB que só têm cinza viram escala de cinza, sem perda.
// Uso: node tools/reduzir-ficha.js <entrada.pdf> <saida.pdf>
import { readFileSync, writeFileSync } from 'node:fs';
import zlib from 'node:zlib';
import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';

const [entrada, saida] = process.argv.slice(2);
const pdf = await PDFDocument.load(readFileSync(entrada), { updateMetadata: false });

// Filtros do PNG (preditor 15): por linha, escolhe o de menor soma.
function comprimir(cinza, larg, alt) {
  const linhas = [];
  for (let y = 0; y < alt; y++) {
    let melhor = null;
    for (let f = 0; f <= 4; f++) {
      const linha = Buffer.alloc(larg + 1);
      linha[0] = f;
      let soma = 0;
      for (let x = 0; x < larg; x++) {
        const a = x ? cinza[y * larg + x - 1] : 0;
        const b = y ? cinza[(y - 1) * larg + x] : 0;
        const c = x && y ? cinza[(y - 1) * larg + x - 1] : 0;
        const p = a + b - c;
        const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
        const previsto = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
        const v = (cinza[y * larg + x] - previsto) & 255;
        linha[x + 1] = v;
        soma += v < 128 ? v : 256 - v;
      }
      if (!melhor || soma < melhor.soma) melhor = { linha, soma };
    }
    linhas.push(melhor.linha);
  }
  return zlib.deflateSync(Buffer.concat(linhas), { level: 9 });
}

const nome = t => PDFName.of(t);
for (const [ref, obj] of pdf.context.enumerateIndirectObjects()) {
  if (!(obj instanceof PDFRawStream) || obj.dict.get(nome('Subtype')) !== nome('Image')) continue;
  if (obj.dict.get(nome('Filter')) !== nome('FlateDecode') || obj.dict.has(nome('DecodeParms'))) continue;
  const larg = obj.dict.get(nome('Width')).asNumber();
  const alt = obj.dict.get(nome('Height')).asNumber();
  const rgb = zlib.inflateSync(obj.contents);
  if (rgb.length !== larg * alt * 3) continue;
  const cinza = Buffer.alloc(larg * alt);
  let soCinza = true;
  for (let i = 0; i < cinza.length && soCinza; i++) {
    cinza[i] = rgb[i * 3];
    soCinza = rgb[i * 3] === rgb[i * 3 + 1] && rgb[i * 3] === rgb[i * 3 + 2];
  }
  if (!soCinza) continue;
  const dados = comprimir(cinza, larg, alt);
  if (dados.length >= obj.contents.length) continue;
  const dict = obj.dict.clone(pdf.context);
  dict.set(nome('ColorSpace'), nome('DeviceGray'));
  dict.set(nome('DecodeParms'), pdf.context.obj({ Predictor: 15, Colors: 1, BitsPerComponent: 8, Columns: larg }));
  dict.set(nome('Length'), PDFNumber.of(dados.length));
  pdf.context.assign(ref, PDFRawStream.of(dict, new Uint8Array(dados)));
  console.log(`imagem ${larg}x${alt}: ${obj.contents.length} → ${dados.length} bytes`);
}
writeFileSync(saida, await pdf.save());
