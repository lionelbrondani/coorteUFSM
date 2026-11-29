// Posições no PDF da ficha (pontos; origem embaixo à esquerda), medidas no arquivo original. As colunas não são iguais.
import { DENTES, ehSuperior, faceInterna, sitiosDaFace } from './esquema.js';

const X1 = [80.4, 96.7, 113, 129.6, 145.4, 161.3, 177.4, 193.4, 209.8, 226.1, 242.2, 258.5, 274.8, 291.1, 307.4, 323.8, 340.1, 356.6, 373.4, 389.8, 406.3, 422.6, 439, 455.5, 471.8, 490.3, 508.8, 523.9, 543.6, 559.9, 576.7, 593, 609.4, 625.9, 644.4, 662.9, 681.4, 699.8, 718.3, 737, 754.8, 772.3, 789.8];
const Y1 = [397.9, 380.6, 364.1, 346.8, 329.5, 312.5, 295.2, 277.9, 260.6, 243.4, 226.1, 208.8, 191.5, 174.5, 157.2, 139.9, 122.6, 105.4, 88.1];
const X2 = [80.2, 96.5, 112.8, 129.1, 144.7, 160.3, 176.2, 192.2, 208.3, 224.4, 240.5, 256.3, 272.6, 289, 305, 321.6, 337.9, 354.2, 371.5, 388.3, 404.6, 421.4, 438, 454.3, 470.9, 489.6, 507.8, 523.2, 542.9, 559.2, 575.8, 592.3, 608.4, 625, 643.4, 661.9, 680.6, 699.4, 717.8, 736.6, 754.3, 771.8, 789.6];
const Y2 = [481.4, 463.2, 445.2, 427, 409, 391, 372.7, 354.7, 336.5, 318.5, 300.5, 282.2, 264.2, 246, 228, 209.8, 191.8, 173.8, 155.5];
const GRADES = { 1: { x: X1, y: Y1, linhas: ['IPV', 'ISG', 'FRP'] }, 2: { x: X2, y: Y2, linhas: ['PS', 'SS', 'NIC'] } };

// Primeira linha de dados (índice em y) de cada face e linha dos números dos dentes.
const PRIMEIRA = { supV: 2, supP: 6, infV: 11, infL: 15 };
const LINHA_NUMERO = { sup: 0, inf: 9 };

// Página 3: imagem de 2141 × 590 px; caixas dos dentes em pixels da imagem (y para baixo).
const IMAGEM = { x: 70.6, y: 278.1, larg: 700.2, alt: 193.2, px: 2141, py: 590 };
const CAIXAS_X = [[34, 168], [180, 314], [325, 456], [469, 601], [613, 747], [758, 892], [902, 1035], [1119, 1249], [1262, 1393], [1407, 1537], [1552, 1681], [1696, 1826], [1841, 1970], [1985, 2115]];
const CAIXAS_Y = { sup: [95, 219], inf: [349, 471] };

export const CABECALHO = {
  nome: { x: 73, y: 474, ate: 390 },
  data: { x: 472, y: 473, barras: { x: 476, y: 469.5, width: 22, height: 13 } },
  examinador: { x: 108, y: 459.7, ate: 389 },
  anotador: { x: 448, y: 459.7, ate: 730 },
  peso: { x: 72, y: 445, ate: 203 },
  altura: { x: 249, y: 445, ate: 387 },
  orto: { nao: 506.2, sim: 551.2, y: 443 },
  rodape: { x: 50, y: 24 },
};

const arcada = d => (ehSuperior(d) ? 'sup' : 'inf');
const posicao = d => DENTES.indexOf(Number(d)) % 14;

// Retângulo da casa de um sítio ("16_V_D") numa linha (IPV/ISG/FRP na página 1; PS/SS/NIC na 2).
export function celula(pagina, chave, linha) {
  const [dente, face, sitio] = chave.split('_');
  const g = GRADES[pagina];
  const col = posicao(dente) * 3 + sitiosDaFace(dente, face).indexOf(sitio);
  const l = PRIMEIRA[arcada(dente) + face] + g.linhas.indexOf(linha);
  return { x1: g.x[col], x2: g.x[col + 1], y1: g.y[l + 1], y2: g.y[l] };
}

// As 6 faixas (3 linhas × 2 faces) que o traço de um dente sem exame atravessa.
export function faixasDoDente(pagina, d) {
  const g = GRADES[pagina];
  const col = posicao(d) * 3;
  return ['V', faceInterna(d)].flatMap(face => g.linhas.map((_, i) => {
    const l = PRIMEIRA[arcada(d) + face] + i;
    return { x1: g.x[col], x2: g.x[col + 3], y1: g.y[l + 1], y2: g.y[l] };
  }));
}

export function caixaNumero(pagina, d) {
  const g = GRADES[pagina];
  const col = posicao(d) * 3;
  const l = LINHA_NUMERO[arcada(d)];
  return { x1: g.x[col], x2: g.x[col + 3], y1: g.y[l + 1], y2: g.y[l] };
}

export function caixaTabela(pagina) {
  const g = GRADES[pagina];
  return { x1: g.x[0], x2: g.x[42], y1: g.y[18], y2: g.y[0] };
}

export function caixaDente(d) {
  const [px1, px2] = CAIXAS_X[posicao(d)];
  const [py1, py2] = CAIXAS_Y[arcada(d)];
  const X = p => IMAGEM.x + p / IMAGEM.px * IMAGEM.larg;
  const Y = p => IMAGEM.y + IMAGEM.alt - p / IMAGEM.py * IMAGEM.alt;
  return { x1: X(px1), x2: X(px2), y1: Y(py2), y2: Y(py1) };
}
