// Gera fichas de exemplo (dados inventados) em test-results/, para conferência visual.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarFichaPdf } from '../app/js/ficha-pdf.js';
import { DENTES, FACES_ICDAS, sitiosDoDente, dentesPadrao } from '../app/js/esquema.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modelo = new Uint8Array(readFileSync(path.join(raiz, 'app', 'ficha', 'ficha-2026.pdf')));
const destino = path.join(raiz, 'test-results');

export function exameCheio(extra) {
  const e = {
    idExame: 'EXEMPLO23456', codigoPaciente: 'ABCD-2345', onda: '2026', dataExame: '2026-11-28',
    examinador: 'Examinador de Exemplo', anotador: 'Anotadora de Exemplo', peso: 58.4, altura: 163, aparelhoOrto: 0,
    dentes: dentesPadrao(), supra: { ipv: {}, isg: {}, frp: {} }, sub: { ps: {}, nic: {}, ss: {} }, icdas: {}, naoRealizadas: {},
  };
  let n = 0;
  DENTES.forEach(d => {
    sitiosDoDente(d).forEach(s => {
      n++;
      if (n % 3 === 0) e.supra.ipv[s.chave] = 1;
      if (n % 5 === 0) e.supra.isg[s.chave] = 1;
      if (n % 11 === 0) e.supra.frp[s.chave] = 1;
      e.sub.ps[s.chave] = n % 17 === 0 ? 12 : 1 + (n * 7) % 4;
      e.sub.nic[s.chave] = n % 23 === 0 ? 10 : (n * 5) % 4;
      if (n % 7 === 0) e.sub.ss[s.chave] = 1;
    });
    e.icdas[d] = {};
    FACES_ICDAS.forEach((f, i) => {
      const s = String((d + i) % 7);
      e.icdas[d][f] = { s, a: s === '0' ? '' : i % 2 ? 'a' : 'i', r: d % 5 === 0 && i < 3 ? ['RC', 'CIV', 'AMG'][i] : '' };
    });
  });
  return Object.assign(e, extra);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(destino, { recursive: true });
  const casos = {
    cheia: exameCheio(),
    ausentes: exameCheio({ dentes: { ...dentesPadrao(), 17: 'a', 46: 'a', 25: 'x', 13: 'd', 33: 'd' }, aparelhoOrto: 1 }),
    'nao-realizada': exameCheio({ naoRealizadas: { sub: 'adolescente não quis continuar', icdas: 'sem tempo' } }),
  };
  for (const [nome, exame] of Object.entries(casos)) {
    writeFileSync(path.join(destino, `ficha-${nome}.pdf`), await gerarFichaPdf(exame, { nome: 'Adolescente de Exemplo da Silva', modelo }));
  }
  console.log('Fichas de exemplo em', destino);
}
