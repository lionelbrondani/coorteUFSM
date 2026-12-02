// Esquema dental da ficha da coorte.
// Módulo compartilhado: sem imports e sem DOM; só `export const` / `export function`
// no topo, para ser copiado ao Apps Script removendo `export`.

// Dentes na ordem da ficha: 17–11, 21–27, 47–41, 31–37 (sem terceiros molares).
export const DENTES = [
  17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27,
  47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37,
];

// Quadrantes na ordem da ficha (da esquerda para a direita na tela): Q1 17→11, Q2 21→27, Q3 31→37, Q4 47→41.
export const QUADRANTES = [
  { q: 1, dentes: [17, 16, 15, 14, 13, 12, 11] },
  { q: 2, dentes: [21, 22, 23, 24, 25, 26, 27] },
  { q: 3, dentes: [31, 32, 33, 34, 35, 36, 37] },
  { q: 4, dentes: [47, 46, 45, 44, 43, 42, 41] },
];

export const CODIGO_ESTADO = { p: 1, a: 0, d: 2, x: 9 };
export const FACES_ICDAS = ['V', 'M', 'O', 'D', 'L'];
export const VALORES_PERIO = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function quadrante(d) {
  return Math.floor(Number(d) / 10);
}

export function ehSuperior(d) {
  const q = quadrante(d);
  return q === 1 || q === 2;
}

// Face interna: palatina (P) nos superiores, lingual (L) nos inferiores.
export function faceInterna(d) {
  return ehSuperior(d) ? 'P' : 'L';
}

// Ordem impressa na ficha: quadrantes 1 e 4 vão de distal a mesial; 2 e 3, de mesial a distal.
export function sitiosDaFace(d, face) {
  const q = quadrante(d);
  return q === 1 || q === 4 ? ['D', face, 'M'] : ['M', face, 'D'];
}

export function chaveSitio(d, face, sitio) {
  return d + '_' + face + '_' + sitio;
}

function sitiosDaFaceDoDente(d, face) {
  return sitiosDaFace(d, face).map(function (sitio) {
    return { dente: Number(d), face: face, sitio: sitio, chave: chaveSitio(d, face, sitio) };
  });
}

// 6 sítios: primeiro a face vestibular, depois a interna.
export function sitiosDoDente(d) {
  return sitiosDaFaceDoDente(d, 'V').concat(sitiosDaFaceDoDente(d, faceInterna(d)));
}

export function examinavel(estado) {
  return estado === 'p' || estado === 'd';
}

export function dentesPadrao() {
  const o = {};
  DENTES.forEach(function (d) { o[d] = 'p'; });
  return o;
}

// Ordem do periograma: superior V (17→27), superior P, inferior V (47→37), inferior L.
// Pula dentes ausentes (a) e não examináveis (x).
export function sequenciaPeriograma(dentes) {
  const superiores = DENTES.filter(ehSuperior);
  const inferiores = DENTES.filter(function (d) { return !ehSuperior(d); });
  const blocos = [[superiores, 'V'], [superiores, 'P'], [inferiores, 'V'], [inferiores, 'L']];
  const saida = [];
  blocos.forEach(function (bloco) {
    bloco[0].forEach(function (d) {
      if (!examinavel(dentes[d])) return;
      sitiosDaFaceDoDente(d, bloco[1]).forEach(function (s) { saida.push(s); });
    });
  });
  return saida;
}

// Ordem do periograma num quadrante: vestibular dos dentes examináveis, depois a face interna, na mesma direção.
export function sequenciaQuadrante(dentes, q) {
  const doQuadrante = QUADRANTES.filter(function (x) { return x.q === Number(q); })[0];
  if (!doQuadrante) return [];
  const saida = [];
  ['V', faceInterna(doQuadrante.dentes[0])].forEach(function (face) {
    doQuadrante.dentes.forEach(function (d) {
      if (!examinavel(dentes[d])) return;
      sitiosDaFaceDoDente(d, face).forEach(function (s) { saida.push(s); });
    });
  });
  return saida;
}
