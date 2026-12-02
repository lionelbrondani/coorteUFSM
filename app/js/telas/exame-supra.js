// Aba Supragengival: toque rápido marca/desmarca IPV, ISG ou FRP por sítio (na tela só cores; no banco 0/1).
// Um quadrante por vez ou a boca toda.
import { sitiosDaFace, examinavel } from '../esquema.js';
import { numeroNaBoca } from '../dentes.js';
import { calcularResumos } from '../resumos.js';
import { CORES } from '../config.js';
import { alternarMarca } from '../supra.js';
import { TODOS, lerVista, faixasDaVista, vistaGuardada, guardarVista, seletorQuadrantesHtml } from '../quadrantes.js';

const INDICES = [
  { id: 'ipv', nome: 'IPV', cor: CORES.placa },
  { id: 'isg', nome: 'ISG', cor: CORES.sangramento },
  { id: 'frp', nome: 'FRP', cor: CORES.frp },
];
// Índice escolhido fora do render, para sobreviver a novos desenhos da aba.
const estado = { indice: 'ipv' };

const cor = id => INDICES.find(i => i.id === id).cor;

export function render(container, ctxExame) {
  const { exame, alterar, somenteLeitura } = ctxExame;
  const supra = () => exame.supra || {};
  const vista = vistaGuardada('supra', exame.idExame) ?? 1;

  function faixa({ titulo, face, metades }) {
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

  container.innerHTML = `<div class="supra${vista === TODOS ? '' : ' quadrante'}">
    <div class="supra-fixo">
      <div class="supra-indices" role="radiogroup" aria-label="Índice">${INDICES.map(i =>
        `<button type="button" role="radio" class="supra-indice" data-indice="${i.id}" style="--cor:${i.cor}">${i.nome}</button>`).join('')}</div>
      <div class="supra-seletor">${seletorQuadrantesHtml(vista)}</div>
    </div>
    ${faixasDaVista(vista).map(faixa).join('')}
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
  }

  container.querySelectorAll('[data-indice]').forEach(b => b.addEventListener('click', () => {
    estado.indice = b.dataset.indice;
    aplicarSelecao();
    quadrados.forEach(pintar);
  }));
  container.querySelector('.supra-seletor').addEventListener('click', e => {
    const b = e.target.closest('[data-quadrante]');
    if (!b) return;
    const nova = lerVista(b.dataset.quadrante);
    if (nova === vista) return;
    guardarVista('supra', exame.idExame, nova);
    render(container, ctxExame);
  });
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
