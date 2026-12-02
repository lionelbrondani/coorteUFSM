// Aba Supragengival: toque rápido marca/desmarca IPV, ISG ou FRP por sítio (na tela só cores; no banco 0/1).
import { faceInterna, sitiosDaFace, examinavel } from '../esquema.js';
import { numeroNaBoca } from '../dentes.js';
import { calcularResumos } from '../resumos.js';
import { CORES } from '../config.js';
import { alternarMarca } from '../supra.js';

const INDICES = [
  { id: 'ipv', nome: 'IPV', cor: CORES.placa },
  { id: 'isg', nome: 'ISG', cor: CORES.sangramento },
  { id: 'frp', nome: 'FRP', cor: CORES.frp },
];
// Dentes de cada metade da faixa, na ordem da ficha.
const SUPERIORES = [[17, 16, 15, 14, 13, 12, 11], [21, 22, 23, 24, 25, 26, 27]];
const INFERIORES = [[47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37]];

// Estado da tela fora do render, para sobreviver a novos desenhos da aba.
const estado = { indice: 'ipv', arcada: 'sup' };

const cor = id => INDICES.find(i => i.id === id).cor;

export function render(container, ctxExame) {
  const { exame, alterar, somenteLeitura } = ctxExame;
  const supra = () => exame.supra || {};

  function faixa(metades, face, titulo) {
    return `<div class="supra-faixa"><div class="supra-faixa-titulo"><span class="selo-face">${titulo}</span></div><div class="supra-metades">${metades.map(dentes =>
      `<div class="supra-metade">${dentes.map(d => {
        const ok = examinavel(exame.dentes[d]);
        return `<div class="supra-dente${ok ? '' : ' apagado'}"><span class="supra-num">${numeroNaBoca(exame.dentes, d)}</span><div class="supra-sitios">${
          sitiosDaFace(d, face).map(s => {
            const chave = `${d}_${face}_${s}`;
            return `<button type="button" class="supra-q" data-chave="${chave}" data-letra="${s}" ${ok && !somenteLeitura ? '' : 'disabled'} aria-label="Dente ${numeroNaBoca(exame.dentes, d)} ${face} ${s}"></button>`;
          }).join('')}</div></div>`;
      }).join('')}</div>`).join('')}</div></div>`;
  }

  const arcadaHtml = (id, dentes, nomeSup, nomeInt, face) =>
    `<div class="supra-arcada" data-arcada="${id}">${faixa(dentes, 'V', nomeSup + ' · vestibular')}${faixa(dentes, face, nomeSup + ' · ' + nomeInt)}</div>`;

  container.innerHTML = `<div class="supra">
    <div class="supra-fixo">
      <div class="supra-indices" role="radiogroup" aria-label="Índice">${INDICES.map(i =>
        `<button type="button" role="radio" class="supra-indice" data-indice="${i.id}" style="--cor:${i.cor}">${i.nome}</button>`).join('')}</div>
      <div class="abas supra-abas-arcada"><button type="button" data-arcada-aba="sup">Superior</button><button type="button" data-arcada-aba="inf">Inferior</button></div>
    </div>
    ${arcadaHtml('sup', SUPERIORES, 'Superior', 'palatina', faceInterna(11))}
    ${arcadaHtml('inf', INFERIORES, 'Inferior', 'lingual', faceInterna(41))}
    <div class="supra-rodape" id="supra-rodape" role="status"></div>
  </div>`;

  const $rodape = container.querySelector('#supra-rodape');
  const quadrados = [...container.querySelectorAll('.supra-q')];

  function pintar(b) {
    const chave = b.dataset.chave;
    const s = supra();
    const marcado = !!(s[estado.indice] && s[estado.indice][chave]);
    b.style.background = marcado ? cor(estado.indice) : '';
    b.classList.toggle('marcado', marcado);
    b.classList.toggle('escura', marcado && estado.indice !== 'ipv');
    const pontos = INDICES.filter(i => i.id !== estado.indice && s[i.id] && s[i.id][chave])
      .map(i => `<i class="supra-ponto" style="background:${i.cor}"></i>`).join('');
    b.innerHTML = `<span class="supra-letra">${b.dataset.letra}</span>${pontos}`;
  }

  function rodape() {
    const r = calcularResumos(exame);
    const f = v => (v === '' ? '—' : v + '%');
    $rodape.textContent = `IPV ${f(r.IPV_pct)} · ISG ${f(r.ISG_pct)} · FRP ${f(r.FRP_pct)}`;
  }

  function aplicarSelecao() {
    container.querySelectorAll('[data-indice]').forEach(b => {
      const ativo = b.dataset.indice === estado.indice;
      b.classList.toggle('ativo', ativo);
      b.setAttribute('aria-checked', String(ativo));
    });
    container.querySelectorAll('[data-arcada-aba]').forEach(b => b.classList.toggle('ativo', b.dataset.arcadaAba === estado.arcada));
    container.querySelectorAll('.supra-arcada').forEach(a => a.classList.toggle('oculta-estreita', a.dataset.arcada !== estado.arcada));
  }

  container.querySelectorAll('[data-indice]').forEach(b => b.addEventListener('click', () => {
    estado.indice = b.dataset.indice;
    aplicarSelecao();
    quadrados.forEach(pintar);
  }));
  container.querySelectorAll('[data-arcada-aba]').forEach(b => b.addEventListener('click', () => {
    estado.arcada = b.dataset.arcadaAba;
    aplicarSelecao();
  }));
  if (!somenteLeitura) {
    // Um só ouvinte; só o quadrado tocado e o rodapé são redesenhados.
    container.querySelector('.supra').addEventListener('click', e => {
      const b = e.target.closest('.supra-q');
      if (!b || b.disabled) return;
      alterar(x => alternarMarca(x, estado.indice, b.dataset.chave));
      pintar(b);
      rodape();
    });
  }

  aplicarSelecao();
  quadrados.forEach(pintar);
  rodape();
}
