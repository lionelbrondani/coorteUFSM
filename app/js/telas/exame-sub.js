// Aba Subgengival: PS, NIC e SS um embaixo do outro, digitados pelo teclado fixo (PS, NIC e, se sangrou, SS de cada sítio).
// Um quadrante por vez (o teclado anda só nele) ou a boca toda (a ordem de sempre, por arcada).
import { sitiosDaFace, examinavel } from '../esquema.js';
import { TODOS, lerVista, faixasDaVista, sequenciaDaVista, vistasCompletasSub, vistaInicialSub, vistaGuardada, guardarVista, seletorQuadrantesHtml } from '../quadrantes.js';
import { numeroNaBoca } from '../dentes.js';
import { CORES } from '../config.js';
import { esc } from '../util.js';
import { criarEstadoPerio, digitar, alternarSS, alternarSSDe, sitioDoSS, voltar, irPara } from '../periograma.js';

const LINHAS = ['PS', 'NIC', 'SS'];
const NOME_FACE = { V: 'Vestibular', P: 'Palatina', L: 'Lingual' };

// Cursor de cada exame e de cada vista (quadrante ou boca toda), mantido entre desenhos e trocas de aba durante a sessão.
const cursores = new Map();

export function render(container, ctxExame) {
  const { exame, alterar, somenteLeitura } = ctxExame;
  const vista = vistaGuardada('sub', exame.idExame) ?? vistaInicialSub(exame);
  const quadrante = vista !== TODOS;
  const sequencia = sequenciaDaVista(exame.dentes, vista);
  const chaveCursor = `${exame.idExame}:${vista}`;
  const indiceDe = new Map(sequencia.map((s, i) => [s.chave, i]));
  const sub = () => exame.sub || {};

  // Recupera o cursor guardado; recria se a sequência mudou e o sítio sumiu (dente marcado ausente).
  const guardado = cursores.get(chaveCursor);
  let estado;
  if (guardado && guardado.chave && indiceDe.has(guardado.chave)) {
    estado = { indice: indiceDe.get(guardado.chave), campo: guardado.estado.campo };
  } else if (guardado && !guardado.chave && guardado.estado.indice === sequencia.length) {
    estado = { indice: sequencia.length, campo: 'ps' };
  } else {
    estado = criarEstadoPerio(sequencia, exame.sub);
  }
  const guardar = () => {
    const s = sequencia[estado.indice];
    cursores.set(chaveCursor, { estado, chave: s ? s.chave : null });
  };
  guardar();

  // Uma metade (7 dentes): números, letras dos sítios e as linhas PS, NIC e SS.
  const metadeHtml = (dentes, face) => {
    const sitios = dentes.flatMap(d => sitiosDaFace(d, face).map((s, k) => ({ d, s, inicio: k === 0, ok: examinavel(exame.dentes[d]), chave: `${d}_${face}_${s}` })));
    const classe = x => (x.inicio ? ' inicio' : '') + (x.ok ? '' : ' apagado');
    return `<div class="sub-metade">
      <span class="sub-rotulo"></span>${dentes.map(d => `<span class="sub-num${examinavel(exame.dentes[d]) ? '' : ' apagado'}">${numeroNaBoca(exame.dentes, d)}</span>`).join('')}
      <span class="sub-rotulo"></span>${sitios.map(x => `<span class="sub-letra${classe(x)}">${x.s}</span>`).join('')}
      ${LINHAS.map(l => `<span class="sub-rotulo">${l}</span>${sitios.map(x => (x.ok
        ? `<button type="button" class="sub-c${classe(x)}" data-i="${indiceDe.get(x.chave)}" data-linha="${l}" ${somenteLeitura ? 'disabled' : ''} aria-label="${l} dente ${numeroNaBoca(exame.dentes, x.d)} ${esc(NOME_FACE[face])} ${x.s}"></button>`
        : `<span class="sub-c vazia${classe(x)}"></span>`)).join('')}`).join('')}
    </div>`;
  };
  const faixaHtml = f => `<div class="sub-faixa"><div class="sub-faixa-titulo"><span class="selo-face">${f.titulo}</span></div><div class="sub-metades">${
    f.metades.map(dentes => metadeHtml(dentes, f.face)).join('')}</div></div>`;

  const valoresTeclado = [0, 1, 2, 3, 4];
  const tecladoHtml = somenteLeitura ? '' : `<div class="sub-teclado" role="group" aria-label="Teclado do periograma">
      <div class="sub-faixa-mais" id="sub-mais" hidden>${[5, 6, 7, 8, 9, 10, 11, 12].map(v => `<button type="button" class="sub-tecla" data-v="${v}">${v}</button>`).join('')}</div>
      <div class="sub-linha">${valoresTeclado.map(v => `<button type="button" class="sub-tecla principal" data-v="${v}">${v}</button>`).join('')}<button type="button" class="sub-tecla" data-acao="mais" aria-expanded="false">5+</button></div>
      <div class="sub-linha dupla"><button type="button" class="sub-tecla ss" data-acao="ss" style="--ss:${CORES.ss}">SS<small id="sub-alvo-ss"></small></button><button type="button" class="sub-tecla" data-acao="voltar">⌫ Voltar</button></div>
    </div>`;

  container.innerHTML = `<div class="perio${somenteLeitura ? ' leitura' : ''}${quadrante ? ' quadrante' : ''}">
    <div class="sub-fixo"><div id="sub-seletor"></div><div class="sub-titulo" id="sub-titulo" role="status" aria-live="polite"></div></div>
    ${faixasDaVista(vista).map(faixaHtml).join('')}
    ${tecladoHtml}
  </div>`;

  const $titulo = container.querySelector('#sub-titulo');
  const celulas = new Map(); // índice do sítio → { PS, NIC, SS }
  container.querySelectorAll('.sub-c[data-i]').forEach(b => {
    const i = Number(b.dataset.i);
    celulas.set(i, { ...celulas.get(i), [b.dataset.linha]: b });
  });
  const $mais = container.querySelector('#sub-mais');
  const $alvoSS = container.querySelector('#sub-alvo-ss');
  const $botaoMais = container.querySelector('[data-acao="mais"]');

  const texto = v => (v === undefined || v === '' ? '' : String(v));

  function pintarSitio(i) {
    const c = celulas.get(i);
    const s = sequencia[i];
    if (!c || !s) return;
    const dados = sub();
    c.PS.textContent = texto((dados.ps || {})[s.chave]);
    c.NIC.textContent = texto((dados.nic || {})[s.chave]);
    const ss = !!(dados.ss || {})[s.chave];
    c.SS.classList.toggle('com-ss', ss);
    c.SS.setAttribute('aria-pressed', String(ss));
    c.SS.style.background = ss ? CORES.ss : '';
    const aqui = !somenteLeitura && i === estado.indice;
    c.PS.classList.toggle('cursor', aqui && estado.campo === 'ps');
    c.NIC.classList.toggle('cursor', aqui && estado.campo === 'nic');
    c.SS.classList.toggle('cursor', aqui && estado.campo === 'ss');
    LINHAS.forEach(l => c[l].classList.toggle('sitio', aqui));
  }

  // Botões Q1–Q4 e Boca toda, com ✓ nos completos; redesenhado a cada ação (o ouvinte fica no contêiner).
  const $seletor = container.querySelector('#sub-seletor');
  function pintarSeletor() {
    $seletor.innerHTML = seletorQuadrantesHtml(vista, vistasCompletasSub(exame));
  }
  $seletor.addEventListener('click', e => {
    const b = e.target.closest('[data-quadrante]');
    if (!b) return;
    const nova = lerVista(b.dataset.quadrante);
    if (nova === vista) return;
    guardarVista('sub', exame.idExame, nova);
    render(container, ctxExame);
  });

  function pintarTitulo() {
    const s = sequencia[estado.indice];
    if (somenteLeitura) $titulo.textContent = quadrante ? `Subgengival · Quadrante ${vista}` : 'Subgengival';
    else if (!sequencia.length) $titulo.textContent = quadrante ? 'Nenhum dente examinável neste quadrante' : 'Nenhum dente examinável';
    else if (!s) $titulo.textContent = quadrante ? `Quadrante ${vista} completo ✓ · escolha o próximo quadrante` : 'Subgengival completo ✓';
    else $titulo.textContent = `${quadrante ? `Q${vista} · ` : ''}Dente ${numeroNaBoca(exame.dentes, s.dente)} · ${NOME_FACE[s.face]} · sítio ${estado.indice + 1} de ${sequencia.length} · ${estado.campo.toUpperCase()}`;
    $titulo.classList.toggle('completo', !somenteLeitura && !!sequencia.length && !s);
    if ($alvoSS) {
      const alvo = sequencia[sitioDoSS(estado, sequencia)]; // o botão diz qual sítio ele marca
      $alvoSS.textContent = alvo ? `${numeroNaBoca(exame.dentes, alvo.dente)} ${alvo.face} ${alvo.sitio}` : '';
    }
  }

  // Altura real do teclado (muda com a faixa 5+ aberta) vira variável CSS do padding e da margem de rolagem.
  const $teclado = container.querySelector('.sub-teclado');
  const $raiz = container.querySelector('.perio');
  function medirTeclado() {
    if ($teclado) $raiz.style.setProperty('--sub-teclado-h', $teclado.offsetHeight + 'px');
  }
  function mostrarCursor() {
    const c = celulas.get(estado.indice);
    if (!c) return;
    // As três linhas do sítio ficam à vista, não só a do cursor.
    c.PS.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    c.SS.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function fecharMais() {
    if (!$mais) return;
    $mais.hidden = true;
    $botaoMais.setAttribute('aria-expanded', 'false');
    medirTeclado();
  }

  // Executa uma ação do teclado e redesenha só o que mudou: célula antiga, célula nova e título.
  function agir(mutar) {
    const antes = estado.indice;
    fecharMais();
    mutar();
    guardar();
    pintarSitio(antes);
    pintarSitio(estado.indice);
    pintarTitulo();
    pintarSeletor();
    mostrarCursor();
  }

  const garantirSub = ex => { if (!ex.sub) ex.sub = { ps: {}, nic: {}, ss: {} }; return ex.sub; };

  if (!somenteLeitura) {
    container.querySelector('.perio').addEventListener('click', e => {
      const celula = e.target.closest('.sub-c[data-i]');
      if (celula && !celula.disabled) {
        const i = Number(celula.dataset.i);
        if (celula.dataset.linha === 'SS' && i === estado.indice && estado.campo === 'ss') {
          agir(() => alterar(ex => alternarSS(estado, sequencia, garantirSub(ex)))); // a casa do cursor: como a tecla SS
        } else if (celula.dataset.linha === 'SS') {
          alterar(ex => alternarSSDe(garantirSub(ex), sequencia[i].chave));
          pintarSitio(i);
        } else {
          agir(() => irPara(estado, i, celula.dataset.linha === 'NIC' ? 'nic' : 'ps'));
        }
        return;
      }
      const tecla = e.target.closest('.sub-tecla');
      if (!tecla) return;
      if (tecla.dataset.v !== undefined) {
        const v = Number(tecla.dataset.v);
        agir(() => { if (estado.indice < sequencia.length) alterar(ex => digitar(estado, sequencia, garantirSub(ex), v)); });
      } else if (tecla.dataset.acao === 'mais') {
        const abrir = $mais.hidden;
        $mais.hidden = !abrir;
        $botaoMais.setAttribute('aria-expanded', String(abrir));
        medirTeclado();
        mostrarCursor();
      } else if (tecla.dataset.acao === 'ss') {
        const alvo = sitioDoSS(estado, sequencia);
        agir(() => { if (alvo >= 0) alterar(ex => alternarSS(estado, sequencia, garantirSub(ex))); });
        if (alvo >= 0) pintarSitio(alvo);
      } else if (tecla.dataset.acao === 'voltar') {
        agir(() => voltar(estado));
      }
    });
  }

  celulas.forEach((_, i) => pintarSitio(i));
  pintarTitulo();
  pintarSeletor();
  medirTeclado();
  if ($teclado && typeof ResizeObserver !== 'undefined') new ResizeObserver(medirTeclado).observe($teclado);
  if (!somenteLeitura) mostrarCursor();
}
