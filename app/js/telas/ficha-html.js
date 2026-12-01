// Ficha completa em HTML, nas seções do papel (no subgengival, PS, NIC e SS, como na tela do exame). Só texto: sem DOM, para poder ser testada no Node.
import { DENTES, ehSuperior, examinavel, faceInterna, sitiosDaFace } from '../esquema.js';
import { numeroNaBoca } from '../dentes.js';
import { calcularResumos } from '../resumos.js';
import { svgDente } from '../odontograma.js';
import { esc, dataBr } from '../util.js';

const ARCADAS = [['Superior', DENTES.filter(ehSuperior)], ['Inferior', DENTES.filter(d => !ehSuperior(d))]];
const NOME_FACE = { V: 'vestibular', P: 'palatina', L: 'lingual' };
const LEGENDA_SUPRA = 'IPV: índice de placa visível · ISG: índice de sangramento gengival · FRP: fator retentivo de placa';
const LEGENDA_SUB = 'PS: profundidade de sondagem · NIC: nível de inserção clínica · SS: sangramento à sondagem';
const INDICES = [
  ['IPV_pct', 'IPV (%)'], ['ISG_pct', 'ISG (%)'], ['FRP_pct', 'FRP (%)'], ['SS_pct', 'SS (%)'],
  ['PS_media', 'PS média (mm)'], ['NIC_media', 'NIC médio (mm)'], ['PS4mais', 'Sítios com PS ≥ 4'],
  ['ICDAS_lesoes', 'Lesões ICDAS'], ['ICDAS_ativas', 'Lesões ativas'], ['restauradas', 'Restaurações'], ['dentesPresentes', 'Dentes examináveis'],
];
const ESTADO = { a: 'ausente', d: 'decíduo', x: 'não examinável' };

const vazio = v => v === undefined || v === null || v === '';
const numero = (v, unidade) => (vazio(v) ? '—' : `${String(v).replace('.', ',')} ${unidade}`);

// `valor(linha, chave)` devolve { texto, marcada } de uma casa de dente examinável.
function tabelaHtml(exame, linhas, valor) {
  const ok = d => examinavel((exame.dentes || {})[d]);
  return ARCADAS.map(([titulo, dentes]) => `<div class="ficha-rolagem"><table class="ficha-tabela">
    <thead><tr><th>${titulo}</th>${dentes.map(d => {
      const estado = ESTADO[(exame.dentes || {})[d]];
      return `<th colspan="3" class="ficha-dente${ok(d) ? '' : ' apagado'}">${numeroNaBoca(exame.dentes, d)}${estado ? `<small>${estado}</small>` : ''}</th>`;
    }).join('')}</tr></thead>
    ${['V', faceInterna(dentes[0])].map(face => `<tbody><tr class="ficha-letras"><th>${NOME_FACE[face]}</th>${
      dentes.map(d => sitiosDaFace(d, face).map(s => `<th>${s}</th>`).join('')).join('')}</tr>${
      linhas.map(l => `<tr><th>${l}</th>${dentes.map(d => sitiosDaFace(d, face).map((s, i) => {
        const chave = `${d}_${face}_${s}`;
        const v = ok(d) ? valor(l, chave) : { texto: '', marcada: false };
        const classes = [i === 0 ? 'inicio' : '', ok(d) ? '' : 'apagado', v.marcada ? 'marcada' : ''].filter(Boolean).join(' ');
        return `<td${classes ? ` class="${classes}"` : ''} data-linha="${l}" data-chave="${chave}">${esc(v.texto)}</td>`;
      }).join('')).join('')}</tr>`).join('')}</tbody>`).join('')}
  </table></div>`).join('');
}

export function tabelaSupraHtml(exame) {
  const s = exame.supra || {};
  const sem = exame.semDado || {};
  return tabelaHtml(exame, ['IPV', 'ISG', 'FRP'], (l, chave) => {
    const marcada = !!(s[l.toLowerCase()] || {})[chave];
    return { texto: marcada ? '1' : (sem[l.toLowerCase()] || {})[chave] ? '' : '0', marcada };
  });
}

export function tabelaSubHtml(exame) {
  const s = exame.sub || {};
  return tabelaHtml(exame, ['PS', 'NIC', 'SS'], (l, chave) => {
    const v = (s[l.toLowerCase()] || {})[chave];
    if (l === 'SS') return { texto: v ? '1' : ((exame.semDado || {}).ss || {})[chave] ? '' : '0', marcada: !!v };
    return { texto: vazio(v) ? '' : String(v), marcada: false };
  });
}

function icdasHtml(exame) {
  return ARCADAS.map(([, dentes]) => `<div class="ficha-rolagem"><div class="ficha-icdas">${dentes.map(d =>
    `<div class="ficha-icdas-dente${examinavel((exame.dentes || {})[d]) ? '' : ' apagado'}"><span>${numeroNaBoca(exame.dentes, d)}</span>${svgDente(exame, d)}</div>`).join('')}</div></div>`).join('');
}

export function fichaHtml(exame, { nome }) {
  const nao = exame.naoRealizadas || {};
  const r = calcularResumos(exame);
  const secao = (id, titulo, legenda, corpo) => `<section class="cartao"><h2>${titulo}</h2>${legenda ? `<p class="sub">${legenda}</p>` : ''}${
    nao[id] ? `<div class="info-texto">Não realizado: ${esc(nao[id])}</div>` : corpo()}</section>`;
  const orto = { 0: 'Não', 1: 'Sim' }[exame.aparelhoOrto] || '—';
  const dados = [
    ['Nome', nome || '—'], ['Código', exame.codigoPaciente], ['Data do exame', dataBr(exame.dataExame)],
    ['Examinador', exame.examinador || '—'], ['Anotador', exame.anotador || '—'],
    ['Peso', numero(exame.peso, 'kg')], ['Altura', numero(exame.altura, 'cm')], ['Aparelho ortodôntico', orto],
  ];
  return `<section class="cartao"><dl class="ficha-dados">${dados.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>
    ${secao('supra', '1. Exames periodontais supragengivais', LEGENDA_SUPRA, () => tabelaSupraHtml(exame))}
    ${secao('sub', '2. Exames periodontais subgengivais', LEGENDA_SUB, () => tabelaSubHtml(exame))}
    ${secao('icdas', '3. ICDAS e restaurações', '', () => icdasHtml(exame))}
    <section class="cartao"><h2>Índices</h2><dl class="ficha-dados">${INDICES.map(([k, t]) => `<div><dt>${t}</dt><dd>${vazio(r[k]) ? '—' : esc(String(r[k]).replace('.', ','))}</dd></div>`).join('')}</dl></section>`;
}
