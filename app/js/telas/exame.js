// Contêiner do exame: abas, salvamento no aparelho (debounce 300 ms) e "não realizado" das etapas.
import { obter } from '../db.js';
import { itensDaFila, dadosSincronizados } from '../fila.js';
import { salvarRascunho, abasConcluidas } from '../exame.js';
import { capturarLocalizacao } from '../gps.js';
import { esc } from '../util.js';
import { icone } from '../icones.js';

// Contrato das abas: cada módulo exporta render(container, ctxExame). O questionário volta quando existir.
const ABAS = [
  { id: 'identificacao', titulo: 'Identificação', icone: 'id', modulo: () => import('./exame-identificacao.js') },
  { id: 'dentes', titulo: 'Dentes', icone: 'dente', modulo: () => import('./exame-dentes.js') },
  { id: 'supra', titulo: 'Supragengival', icone: 'supra', modulo: () => import('./exame-supra.js') },
  { id: 'sub', titulo: 'Subgengival', icone: 'sub', modulo: () => import('./exame-sub.js') },
  { id: 'icdas', titulo: 'ICDAS', icone: 'icdas', modulo: () => import('./exame-icdas.js') },
  { id: 'revisar', titulo: 'Revisar', icone: 'revisar', modulo: () => import('./exame-revisar.js') },
];
const COM_NAO_REALIZADO = ['supra', 'sub', 'icdas'];
const ATRASO_MS = 300;

async function carregar(idExame, somenteLeitura, email) {
  const rascunho = await obter('rascunhos', idExame);
  if (rascunho) return rascunho;
  if (!somenteLeitura) return null;
  const item = (await itensDaFila(email)).find(i => i.envio.idExame === idExame);
  return item ? item.envio : null;
}

export async function render(container, ctx) {
  const { idExame, somenteLeitura = false } = ctx.parametros;
  const exame = await carregar(idExame, somenteLeitura, ctx.conta.email);
  if (!exame) {
    container.innerHTML = '<section class="cartao"><h1>Exame não encontrado</h1><p class="sub">Ele pode já ter sido enviado.</p><button type="button" class="btn-pri" id="btn-inicio">Voltar ao início</button></section>';
    container.querySelector('#btn-inicio').addEventListener('click', () => ctx.navegar('inicio'));
    return;
  }
  const dados = await dadosSincronizados(ctx.conta.email).catch(() => null);

  container.innerHTML = `
    <section class="cartao exame-topo">
      <div class="exame-paciente">${icone('paciente')}<span><strong>${esc(exame.codigoPaciente)}</strong>${exame.pacienteNovo ? ' · ' + esc(exame.pacienteNovo.nome) : ''}${somenteLeitura ? ' · somente leitura' : ''}</span></div>
      <div id="estado-salvo" class="estado-salvo" role="status"></div>
    </section>
    <nav class="abas abas-exame" id="abas" role="tablist"></nav>
    <div id="nao-realizado"></div>
    <section class="cartao" id="aba-conteudo"></section>`;
  const $estado = container.querySelector('#estado-salvo');
  const $abas = container.querySelector('#abas');
  const $nao = container.querySelector('#nao-realizado');
  const $conteudo = container.querySelector('#aba-conteudo');

  // Salvamento: cada alteração agenda uma gravação; falha mostra aviso e a próxima alteração tenta de novo.
  let timer = null;
  let gravando = Promise.resolve();
  let travado = false; // durante o envio, nada mais grava o rascunho (ele será apagado)
  function mostrarEstado(ok) {
    $estado.className = ok ? 'estado-salvo ok' : 'estado-salvo falha';
    $estado.textContent = ok ? 'Salvo no aparelho ✓' : 'NÃO SALVO NO APARELHO';
  }
  // Tela já desmontada (o contêiner foi limpo): o estado visível não existe mais.
  const vivo = () => $estado.isConnected;
  function gravar() {
    clearTimeout(timer);
    timer = null;
    if (travado) return gravando;
    // Alterações do aluno pendentes ao sair ainda são gravadas; salvarRascunho recusa sobrescrever rascunho mais novo.
    gravando = gravando.then(() => salvarRascunho(exame)).then(() => mostrarEstado(true), () => mostrarEstado(false));
    return gravando;
  }
  function alterar(mutador) {
    if (somenteLeitura || travado) return;
    mutador(exame);
    marcarConcluidas();
    $estado.className = 'estado-salvo';
    $estado.textContent = 'Salvando…';
    clearTimeout(timer);
    timer = setTimeout(gravar, ATRASO_MS);
  }
  if (!somenteLeitura) mostrarEstado(true);
  // Saída pela logo do topo (ou qualquer troca de tela): grava antes o que ainda espera o atraso.
  if (!somenteLeitura) ctx.antesDeSair(() => (timer ? gravar() : gravando));

  // Ao esconder a página (trocar de app, bloquear a tela, fechar), grava já o que estiver esperando o atraso.
  const aoOcultar = e => {
    if (e.type === 'visibilitychange' && document.visibilityState !== 'hidden') return;
    if (timer) gravar();
    if (!vivo()) {
      document.removeEventListener('visibilitychange', aoOcultar);
      window.removeEventListener('pagehide', aoOcultar);
    }
  };
  if (!somenteLeitura) {
    document.addEventListener('visibilitychange', aoOcultar);
    window.addEventListener('pagehide', aoOcultar);
  }

  // GPS: uma vez, ao abrir pela primeira vez; nunca bloqueia a tela.
  const gpsPronto = !somenteLeitura && exame.gps === undefined
    ? capturarLocalizacao().then(g => { if (vivo()) alterar(e => { e.gps = g; }); return g; })
    : Promise.resolve(exame.gps ?? null);

  const ctxExame = {
    exame, alterar, somenteLeitura, ctx, dados, gpsPronto,
    irPara: id => abrir(id),
    salvarAgora: () => (timer ? gravar() : gravando),
    travar: () => { travado = true; clearTimeout(timer); timer = null; return gravando; },
    destravar: () => { travado = false; },
  };

  let atual = ABAS.some(a => a.id === ctx.parametros.aba) ? ctx.parametros.aba : 'identificacao';
  let geracao = 0;

  function desenharAbas() {
    $abas.innerHTML = ABAS.map(a => `<button type="button" role="tab" data-aba="${a.id}" class="${a.id === atual ? 'ativo' : ''}" aria-selected="${a.id === atual}">${icone(a.icone, 'p')}<span>${esc(a.titulo)}</span></button>`).join('');
    marcarConcluidas();
  }

  // ✓ verde nas etapas sem pendência; atualizado a cada alteração, sem redesenhar as abas.
  function marcarConcluidas() {
    const feitas = abasConcluidas(exame);
    $abas.querySelectorAll('[data-aba]').forEach(b => {
      const ok = b.querySelector('.ok');
      if (feitas.has(b.dataset.aba) && !ok) b.insertAdjacentHTML('beforeend', '<span class="ok" aria-label="concluída">✓</span>');
      if (!feitas.has(b.dataset.aba) && ok) ok.remove();
    });
  }

  async function abrir(id) {
    atual = id;
    const minha = ++geracao;
    desenharAbas();
    $conteudo.innerHTML = '';
    $nao.innerHTML = '';
    const aba = ABAS.find(a => a.id === id);
    if (COM_NAO_REALIZADO.includes(id)) {
      const motivo = (exame.naoRealizadas || {})[id];
      if (desenharNaoRealizado(id, motivo)) return;
    }
    let modulo;
    try {
      modulo = await aba.modulo();
    } catch {
      if (minha === geracao) $conteudo.innerHTML = `<h2>${esc(aba.titulo)}</h2><p class="sub">Em construção</p>`;
      return;
    }
    if (minha !== geracao) return;
    try {
      await modulo.render($conteudo, ctxExame);
    } catch (e) {
      console.error(e);
      if (minha === geracao) $conteudo.innerHTML = '<p class="erro-texto">Não foi possível abrir esta aba.</p>';
    }
  }

  // Devolve true quando a etapa está marcada como não realizada (o conteúdo da aba fica no lugar do motivo).
  function desenharNaoRealizado(id, motivo) {
    if (motivo) {
      $conteudo.innerHTML = `<h2>${esc(ABAS.find(a => a.id === id).titulo)}</h2>
        <div class="info-texto">Não realizado. Motivo: ${esc(motivo)}</div>
        ${somenteLeitura ? '' : '<button type="button" class="btn-sec" id="btn-desfazer">Desfazer</button>'}`;
      const d = $conteudo.querySelector('#btn-desfazer');
      if (d) d.addEventListener('click', () => { alterar(e => { delete e.naoRealizadas[id]; }); abrir(id); });
      return true;
    }
    if (somenteLeitura) return false;
    $nao.innerHTML = `<div class="cartao nao-realizado"><button type="button" class="btn-sec btn-pequeno" id="btn-nao">Marcar como não realizado</button>
      <form id="form-motivo" hidden><label class="campo"><span>Motivo</span><input type="text" name="motivo" required autocomplete="off"></label>
      <button type="submit" class="btn-pri btn-pequeno">Confirmar</button> <button type="button" class="btn-sec btn-pequeno" id="btn-nao-cancelar">Cancelar</button></form></div>`;
    const form = $nao.querySelector('#form-motivo');
    const botao = $nao.querySelector('#btn-nao');
    botao.addEventListener('click', () => { form.hidden = false; botao.hidden = true; form.motivo.focus(); });
    $nao.querySelector('#btn-nao-cancelar').addEventListener('click', () => { form.hidden = true; botao.hidden = false; });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const m = form.motivo.value.trim();
      if (!m) return;
      alterar(x => { x.naoRealizadas = { ...x.naoRealizadas, [id]: m }; });
      abrir(id);
    });
    return false;
  }

  $abas.addEventListener('click', e => {
    const b = e.target.closest('[data-aba]');
    if (b) abrir(b.dataset.aba);
  });
  abrir(atual);
}
