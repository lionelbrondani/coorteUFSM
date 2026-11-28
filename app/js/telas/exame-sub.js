// Aba Subgengival: periograma digitado pelo teclado fixo (PS depois NIC de cada sítio, na ordem da ficha).
import { faceInterna, sitiosDaFace, examinavel, sequenciaPeriograma } from '../esquema.js';
import { CORES } from '../config.js';
import { esc } from '../util.js';
import { criarEstadoPerio, digitar, alternarSS, voltar, irPara } from '../periograma.js';

const SUPERIORES = [[17, 16, 15, 14, 13, 12, 11], [21, 22, 23, 24, 25, 26, 27]];
const INFERIORES = [[47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37]];
const NOME_FACE = { V: 'Vestibular', P: 'Palatina', L: 'Lingual' };
const FAIXAS = [
  { dentes: SUPERIORES, face: () => 'V', titulo: 'Superior vestibular' },
  { dentes: SUPERIORES, face: () => faceInterna(11), titulo: 'Superior palatina' },
  { dentes: INFERIORES, face: () => 'V', titulo: 'Inferior vestibular' },
  { dentes: INFERIORES, face: () => faceInterna(41), titulo: 'Inferior lingual' },
];

// Cursor de cada exame, mantido entre desenhos da aba e trocas de aba durante a sessão.
const cursores = new Map();

export function render(container, ctxExame) {
  const { exame, alterar, somenteLeitura } = ctxExame;
  const sequencia = sequenciaPeriograma(exame.dentes);
  const indiceDe = new Map(sequencia.map((s, i) => [s.chave, i]));
  const sub = () => exame.sub || {};

  // Recupera o cursor guardado; recria se a sequência mudou e o sítio sumiu (dente marcado ausente).
  const guardado = cursores.get(exame.idExame);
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
    cursores.set(exame.idExame, { estado, chave: s ? s.chave : null });
  };
  guardar();

  const faixaHtml = f => {
    const face = f.face();
    return `<div class="sub-faixa"><div class="sub-faixa-titulo">${f.titulo}</div><div class="sub-metades">${f.dentes.map(dentes =>
      `<div class="sub-metade">${dentes.map(d => {
        const ok = examinavel(exame.dentes[d]);
        return `<div class="sub-dente${ok ? '' : ' apagado'}"><span class="sub-num">${d}</span><div class="sub-sitios">${
          sitiosDaFace(d, face).map(s => {
            const chave = `${d}_${face}_${s}`;
            if (!ok) return '<span class="sub-c vazia"></span>';
            return `<button type="button" class="sub-c" data-i="${indiceDe.get(chave)}" ${somenteLeitura ? 'disabled' : ''} aria-label="Dente ${d} ${esc(NOME_FACE[face])} ${s}"><span class="sub-ps"></span><span class="sub-sep">|</span><span class="sub-nic"></span></button>`;
          }).join('')}</div></div>`;
      }).join('')}</div>`).join('')}</div></div>`;
  };

  const valoresTeclado = [0, 1, 2, 3, 4];
  const tecladoHtml = somenteLeitura ? '' : `<div class="sub-teclado" role="group" aria-label="Teclado do periograma">
      <div class="sub-faixa-mais" id="sub-mais" hidden>${[5, 6, 7, 8, 9, 10, 11, 12].map(v => `<button type="button" class="sub-tecla" data-v="${v}">${v}</button>`).join('')}</div>
      <div class="sub-linha">${valoresTeclado.map(v => `<button type="button" class="sub-tecla principal" data-v="${v}">${v}</button>`).join('')}<button type="button" class="sub-tecla" data-acao="mais" aria-expanded="false">5+</button></div>
      <div class="sub-linha dupla"><button type="button" class="sub-tecla ss" data-acao="ss" style="--ss:${CORES.ss}">SS</button><button type="button" class="sub-tecla" data-acao="voltar">⌫ Voltar</button></div>
    </div>`;

  container.innerHTML = `<div class="perio${somenteLeitura ? ' leitura' : ''}">
    <div class="sub-fixo"><div class="sub-titulo" id="sub-titulo" role="status" aria-live="polite"></div></div>
    ${FAIXAS.map(faixaHtml).join('')}
    ${tecladoHtml}
  </div>`;

  const $titulo = container.querySelector('#sub-titulo');
  const celulas = new Map([...container.querySelectorAll('.sub-c[data-i]')].map(b => [Number(b.dataset.i), b]));
  const $mais = container.querySelector('#sub-mais');
  const $botaoMais = container.querySelector('[data-acao="mais"]');

  const texto = v => (v === undefined || v === '' ? '·' : String(v));

  function pintarCelula(i) {
    const b = celulas.get(i);
    const s = sequencia[i];
    if (!b || !s) return;
    const dados = sub();
    b.querySelector('.sub-ps').textContent = texto((dados.ps || {})[s.chave]);
    b.querySelector('.sub-nic').textContent = texto((dados.nic || {})[s.chave]);
    const ss = !!(dados.ss || {})[s.chave];
    b.classList.toggle('com-ss', ss);
    b.style.background = ss ? CORES.ss : '';
    const cursor = !somenteLeitura && i === estado.indice;
    b.classList.toggle('cursor', cursor);
    b.classList.toggle('espera-ps', cursor && estado.campo === 'ps');
    b.classList.toggle('espera-nic', cursor && estado.campo === 'nic');
  }

  function pintarTitulo() {
    const s = sequencia[estado.indice];
    if (somenteLeitura) $titulo.textContent = 'Subgengival';
    else if (!sequencia.length) $titulo.textContent = 'Nenhum dente examinável';
    else if (!s) $titulo.textContent = 'Subgengival completo ✓';
    else $titulo.textContent = `Dente ${s.dente} · ${NOME_FACE[s.face]} · sítio ${estado.indice + 1} de ${sequencia.length} · ${estado.campo === 'ps' ? 'PS' : 'NIC'}`;
    $titulo.classList.toggle('completo', !somenteLeitura && !!sequencia.length && !s);
  }

  // Altura real do teclado (muda com a faixa 5+ aberta) vira variável CSS do padding e da margem de rolagem.
  const $teclado = container.querySelector('.sub-teclado');
  const $raiz = container.querySelector('.perio');
  function medirTeclado() {
    if ($teclado) $raiz.style.setProperty('--sub-teclado-h', $teclado.offsetHeight + 'px');
  }
  function mostrarCursor() {
    const b = celulas.get(estado.indice);
    if (b) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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
    pintarCelula(antes);
    pintarCelula(estado.indice);
    pintarTitulo();
    mostrarCursor();
  }

  const garantirSub = ex => { if (!ex.sub) ex.sub = { ps: {}, nic: {}, ss: {} }; return ex.sub; };

  if (!somenteLeitura) {
    container.querySelector('.perio').addEventListener('click', e => {
      const celula = e.target.closest('.sub-c[data-i]');
      if (celula && !celula.disabled) {
        agir(() => irPara(estado, Number(celula.dataset.i)));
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
        agir(() => { if (estado.indice < sequencia.length) alterar(ex => alternarSS(estado, sequencia, garantirSub(ex))); });
      } else if (tecla.dataset.acao === 'voltar') {
        agir(() => voltar(estado));
      }
    });
  }

  celulas.forEach((_, i) => pintarCelula(i));
  pintarTitulo();
  medirTeclado();
  if ($teclado && typeof ResizeObserver !== 'undefined') new ResizeObserver(medirTeclado).observe($teclado);
  if (!somenteLeitura) mostrarCursor();
}
