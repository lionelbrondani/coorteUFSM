// Odontograma ICDAS: geometria das faces, códigos, cores e desenho em SVG (texto).
// Portado da Ficha PED. Sem DOM: devolve strings, para poder ser testado no Node.
import { CORES, ICDAS, ATIVIDADE, RESTAURACOES } from './config.js';
import { FACES_ICDAS, ehSuperior } from './esquema.js';
import { numeroNaBoca } from './dentes.js';
import { esc } from './util.js';

const quadrante = d => Math.floor(Number(d) / 10);

export function nomeFace(d, f) {
  return {
    V: 'Vestibular',
    M: 'Mesial',
    D: 'Distal',
    O: Number(d) % 10 <= 3 ? 'Incisal' : 'Oclusal',
    L: ehSuperior(d) ? 'Palatina' : 'Lingual',
  }[f];
}

// Faces em coordenadas de 0 a 1. Superiores: vestibular em cima; inferiores: embaixo.
// Mesial sempre voltada para a linha média.
export function geometria(d) {
  const u = Number(d) % 10;
  const c = u <= 3 ? { x1: .22, x2: .78, y1: .40, y2: .60 }
    : u <= 5 ? { x1: .32, x2: .68, y1: .32, y2: .68 }
      : { x1: .27, x2: .73, y1: .27, y2: .73 };
  const sup = ehSuperior(d);
  const ladoDireito = quadrante(d) === 1 || quadrante(d) === 4;
  const g = {};
  g[sup ? 'V' : 'L'] = { pts: [[0, 0], [1, 0], [c.x2, c.y1], [c.x1, c.y1]], eixo: 'h', centro: [.5, c.y1 / 2], larg: (1 + c.x2 - c.x1) / 2 };
  g[sup ? 'L' : 'V'] = { pts: [[0, 1], [1, 1], [c.x2, c.y2], [c.x1, c.y2]], eixo: 'h', centro: [.5, (1 + c.y2) / 2], larg: (1 + c.x2 - c.x1) / 2 };
  g[ladoDireito ? 'D' : 'M'] = { pts: [[0, 0], [c.x1, c.y1], [c.x1, c.y2], [0, 1]], eixo: 'v', centro: [c.x1 / 2, .5], larg: c.x1, comp: (1 + c.y2 - c.y1) / 2 };
  g[ladoDireito ? 'M' : 'D'] = { pts: [[1, 0], [c.x2, c.y1], [c.x2, c.y2], [1, 1]], eixo: 'v', centro: [(1 + c.x2) / 2, .5], larg: 1 - c.x2, comp: (1 + c.y2 - c.y1) / 2 };
  g.O = { pts: [[c.x1, c.y1], [c.x2, c.y1], [c.x2, c.y2], [c.x1, c.y2]], eixo: 'h', centro: [.5, .5], larg: c.x2 - c.x1 };
  return g;
}

export function valorIcdas(exame, d, f) {
  const v = ((exame.icdas || {})[d] || {})[f];
  return { s: '', a: '', r: '', ...(v || {}) };
}

export function codigoIcdas(v) {
  const partes = [];
  if (v.r) partes.push(v.r);
  if (v.s && !(v.r && v.s === '0')) partes.push(v.s + (v.s !== '0' ? v.a : ''));
  return partes.join('/');
}

export function corIcdas(v) {
  const s = v.s === '' ? -1 : +v.s;
  if (s >= 5) return CORES.icdas56;
  if (s >= 3) return CORES.icdas34;
  if (s >= 1) return CORES.icdas12;
  if (v.r) return CORES.restauracao;
  if (s === 0) return CORES.icdas0;
  return null;
}

// Grava a face em exame.icdas (só s, a, r). Face vazia é removida; dente sem faces também.
export function gravarFace(exame, d, f, v) {
  const s = v.s || '';
  const face = { s, a: s && s !== '0' ? (v.a || '') : '', r: v.r || '' };
  exame.icdas = exame.icdas || {};
  if (!face.s && !face.a && !face.r) {
    if (exame.icdas[d]) {
      delete exame.icdas[d][f];
      if (!Object.keys(exame.icdas[d]).length) delete exame.icdas[d];
    }
  } else {
    exame.icdas[d] = exame.icdas[d] || {};
    exame.icdas[d][f] = face;
  }
}

const pontosSvg = pts => pts.map(p => (p[0] * 100).toFixed(1) + ',' + (p[1] * 100).toFixed(1)).join(' ');

function textoSvg(texto, x, y, larguraMax, vertical) {
  const tam = texto.length <= 2 ? 17 : texto.length === 3 ? 14 : 12;
  const estimada = texto.length * tam * .62;
  const ajuste = estimada > larguraMax ? ` textLength="${larguraMax.toFixed(1)}" lengthAdjust="spacingAndGlyphs"` : '';
  const giro = vertical ? ` transform="rotate(-90 ${x.toFixed(1)} ${y.toFixed(1)})"` : '';
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${tam}" fill="#14202e" text-anchor="middle" dominant-baseline="central"${ajuste}${giro}>${esc(texto)}</text>`;
}

// SVG de um dente com o código de cada face. faceSelecionada destaca a face no editor.
export function svgDente(exame, d, faceSelecionada) {
  const g = geometria(d);
  let faces = '';
  let textos = '';
  FACES_ICDAS.forEach(f => {
    const v = valorIcdas(exame, d, f);
    const cor = corIcdas(v);
    const classes = 'face' + (f === faceSelecionada ? ' selecionada' : '');
    faces += `<polygon points="${pontosSvg(g[f].pts)}" class="${classes}" data-face="${f}"${cor ? ` style="fill:${cor}"` : ''}/>`;
    const codigo = codigoIcdas(v);
    if (codigo) {
      const [cx, cy] = g[f].centro;
      const vertical = g[f].eixo === 'v';
      textos += textoSvg(codigo, cx * 100, cy * 100, (vertical ? g[f].comp : g[f].larg) * 92, vertical);
    }
  });
  if (faceSelecionada) {
    // redesenhada por cima para a borda aparecer inteira
    faces += `<polygon points="${pontosSvg(g[faceSelecionada].pts)}" class="face selecionada" data-face="${faceSelecionada}" style="fill:none;pointer-events:none"/>`;
  }
  return `<svg class="dente-svg" viewBox="-3 -3 106 106" role="img" aria-label="Dente ${numeroNaBoca(exame.dentes, d)}">${faces}${textos}</svg>`;
}

// Legenda da lupa do ICDAS: escores (com a cor do desenho), atividade e restaurações.
export function legendaIcdasHtml() {
  const amostra = cor => `<i class="legenda-cor" style="background:${cor || '#fff'}" aria-hidden="true"></i>`;
  const linha = (cor, codigo, texto) => `<li>${cor === null ? '' : amostra(cor)}<b>${esc(codigo)}</b><span>${esc(texto)}</span></li>`;
  return `<h3>Escore ICDAS</h3><ul class="legenda-lista">${ICDAS.map(i => linha(corIcdas({ s: i.s, a: '', r: '' }), i.s, i.texto)).join('')}</ul>
    <h3>Atividade</h3><ul class="legenda-lista">${ATIVIDADE.map(a => linha(null, a.v, a.texto)).join('')}</ul>
    <h3>Restauração</h3><ul class="legenda-lista">${RESTAURACOES.map(r => linha(CORES.restauracao, r.c, r.texto)).join('')}</ul>`;
}
