// Aba ICDAS: odontograma de um quadrante ou da boca toda; tocar numa face abre o editor (folha inferior).
// A lupa abre a legenda dos escores, da atividade e das restaurações.
import { examinavel, ehSuperior } from '../esquema.js';
import { ICDAS, ATIVIDADE, RESTAURACOES } from '../config.js';
import { valorIcdas, svgDente, gravarFace, nomeFace, legendaIcdasHtml } from '../odontograma.js';
import { calcularResumos } from '../resumos.js';
import { numeroNaBoca } from '../dentes.js';
import { esc } from '../util.js';
import { icone } from '../icones.js';
import { TODOS, lerVista, arcadasDaVista, dentesDaVista, vistaGuardada, guardarVista, seletorQuadrantesHtml } from '../quadrantes.js';

const lupa = `<button type="button" class="btn-lupa" data-legenda aria-label="Legenda dos escores">${icone('buscar', 'p')}</button>`;

export function render(container, ctxExame) {
  const { exame, alterar, somenteLeitura } = ctxExame;
  const vista = vistaGuardada('icdas', exame.idExame) ?? 1;
  let aberto = null; // { d, f } do editor
  // O editor anda só pelos dentes examináveis da vista (o quadrante escolhido ou a boca toda).
  const lista = () => dentesDaVista(vista).filter(d => examinavel(exame.dentes[d]));
  // Número do dente em boca: o decíduo equivalente quando o estado é 'd'.
  const numero = d => numeroNaBoca(exame.dentes, d);

  function celula(d) {
    const ok = examinavel(exame.dentes[d]);
    const rot = `<span class="icdas-num">${numero(d)}</span>`;
    const desenho = `<div class="icdas-desenho">${svgDente(exame, d)}</div>`;
    return `<div class="icdas-dente${ok ? '' : ' apagado'}" data-dente="${d}">${ehSuperior(d) ? rot + desenho : desenho + rot}</div>`;
  }
  const arcada = (metades, titulo) => `<div class="icdas-arcada"><div class="icdas-arcada-titulo"><span class="selo-face">${titulo}</span></div>
    <div class="icdas-metades">${metades.map(m => `<div class="icdas-metade">${m.map(celula).join('')}</div>`).join('')}</div></div>`;

  container.innerHTML = `<div class="icdas${vista === TODOS ? '' : ' quadrante'}">
    <h2>ICDAS e restaurações ${lupa}</h2>
    <p class="ajuda">${somenteLeitura ? 'Exame enviado: somente leitura.' : 'Toque numa face para registrar o escore, a atividade e a restauração.'}</p>
    <div class="icdas-fixo">${seletorQuadrantesHtml(vista)}</div>
    ${arcadasDaVista(vista).map(a => arcada(a.metades, a.titulo)).join('')}
    <div class="icdas-rodape" id="icdas-rodape" role="status"></div>
    <div class="icdas-folha-lugar"></div>
    <div class="icdas-legenda-lugar"></div></div>`;
  const $rodape = container.querySelector('#icdas-rodape');
  const $lugar = container.querySelector('.icdas-folha-lugar');
  const $legenda = container.querySelector('.icdas-legenda-lugar');

  function abrirLegenda() {
    $legenda.innerHTML = `<div class="icdas-fundo legenda-fundo" data-fechar-legenda></div>
      <div class="icdas-legenda" role="dialog" aria-label="Legenda dos escores">
        <div class="icdas-folha-topo"><div class="icdas-folha-titulo">Legenda</div>
          <button type="button" class="btn-sec" data-fechar-legenda aria-label="Fechar legenda">✕</button></div>
        ${legendaIcdasHtml()}</div>`;
  }

  function rodape() {
    const r = calcularResumos(exame);
    $rodape.textContent = `Faces com lesão (ICDAS 1 a 6): ${r.ICDAS_lesoes === '' ? '—' : r.ICDAS_lesoes} · Restauradas: ${r.restauradas === '' ? '—' : r.restauradas}`;
  }

  function repintarDente(d) {
    const caixa = container.querySelector(`.icdas-dente[data-dente="${d}"] .icdas-desenho`);
    if (caixa) caixa.innerHTML = svgDente(exame, d);
  }

  function folha() {
    const { d, f } = aberto;
    const v = valorIcdas(exame, d, f);
    const desc = ICDAS.find(i => i.s === v.s);
    const semAtividade = !v.s || v.s === '0';
    const l = lista();
    const i = l.indexOf(d);
    return `<div class="icdas-fundo" data-fechar></div>
    <div class="icdas-folha" role="dialog" aria-label="Editor da face">
      <div class="icdas-folha-topo"><div><div class="icdas-folha-titulo">Dente ${numero(d)} · ${nomeFace(d, f)}</div>
        <div class="ajuda">Toque no desenho para trocar de face</div></div>
        <button type="button" class="btn-sec" data-fechar aria-label="Fechar">✕</button></div>
      <div class="icdas-corpo">
        <div class="icdas-editor-dente" data-dente="${d}">${svgDente(exame, d, f)}</div>
        <div class="icdas-campos">
          <div class="icdas-rotulo">Escore ICDAS ${lupa}</div>
          <div class="icdas-chips c7">${ICDAS.map(x => `<button type="button" class="chip${v.s === x.s ? ' on' : ''}" data-s="${x.s}">${x.s}</button>`).join('')}</div>
          <div class="icdas-desc">${desc ? `<b>${desc.s}</b> – ${esc(desc.texto)}` : 'Selecione o escore (toque de novo para desmarcar).'}</div>
          <div class="icdas-rotulo">Atividade</div>
          <div class="icdas-chips c2">${ATIVIDADE.map(a => `<button type="button" class="chip${v.a === a.v ? ' on' : ''}" data-a="${a.v}"${semAtividade ? ' disabled' : ''}>${a.texto}</button>`).join('')}</div>
          <div class="icdas-rotulo">Restauração</div>
          <div class="icdas-chips c4">${RESTAURACOES.map(r => `<button type="button" class="chip${v.r === r.c ? ' on' : ''}" data-r="${r.c}" title="${esc(r.texto)}">${r.c}</button>`).join('')}</div>
        </div></div>
      <div class="icdas-folha-rodape">
        <button type="button" class="btn-sec" data-mover="-1"${i <= 0 ? ' disabled' : ''}>‹ Dente anterior</button>
        <button type="button" class="btn-sec" data-mover="1"${i >= l.length - 1 ? ' disabled' : ''}>Próximo dente ›</button>
        <button type="button" class="btn-sec btn-perigo" data-limpar>Limpar face</button>
        <button type="button" class="btn-pri" data-fechar>Concluir</button>
      </div></div>`;
  }

  function pintarFolha() {
    $lugar.innerHTML = aberto ? folha() : '';
  }

  function mudarFace(mutador) {
    const { d, f } = aberto;
    const v = valorIcdas(exame, d, f);
    mutador(v);
    alterar(ex => gravarFace(ex, d, f, v));
    repintarDente(d);
    rodape();
    pintarFolha();
  }

  container.querySelector('.icdas').addEventListener('click', e => {
    const alvo = e.target;
    // Legenda primeiro: abrir ou fechar a lupa não mexe no editor aberto.
    if (alvo.closest('[data-fechar-legenda]')) { $legenda.innerHTML = ''; return; }
    if (alvo.closest('[data-legenda]')) { abrirLegenda(); return; }
    const botaoVista = alvo.closest('[data-quadrante]');
    if (botaoVista) {
      const nova = lerVista(botaoVista.dataset.quadrante);
      if (nova !== vista) { guardarVista('icdas', exame.idExame, nova); render(container, ctxExame); }
      return;
    }
    if (alvo.closest('[data-fechar]')) { aberto = null; pintarFolha(); return; }
    const chip = alvo.closest('.chip');
    if (chip && aberto) {
      if (chip.disabled) return;
      const { s, a, r } = chip.dataset;
      mudarFace(v => {
        if (s !== undefined) { v.s = v.s === s ? '' : s; if (!v.s || v.s === '0') v.a = ''; }
        if (a !== undefined) v.a = v.a === a ? '' : a;
        if (r !== undefined) v.r = v.r === r ? '' : r;
      });
      return;
    }
    if (alvo.closest('[data-limpar]') && aberto) { mudarFace(v => { v.s = ''; v.a = ''; v.r = ''; }); return; }
    const mover = alvo.closest('[data-mover]');
    if (mover && aberto) {
      const l = lista();
      const novo = l[l.indexOf(aberto.d) + Number(mover.dataset.mover)];
      if (novo) { aberto = { d: novo, f: aberto.f }; pintarFolha(); }
      return;
    }
    const poligono = alvo.closest('polygon[data-face]');
    const dente = alvo.closest('[data-dente]');
    if (!poligono || !dente) return;
    const d = Number(dente.dataset.dente);
    if (aberto) { aberto = { d, f: poligono.dataset.face }; pintarFolha(); return; } // troca de face no desenho do editor
    if (somenteLeitura || !examinavel(exame.dentes[d])) return;
    aberto = { d, f: poligono.dataset.face };
    pintarFolha();
  });

  rodape();
}
