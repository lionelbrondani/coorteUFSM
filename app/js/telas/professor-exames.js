// Professor: todos os exames recebidos, com busca e filtros. Precisa de internet; nada fica no aparelho.
import { chamar, ErroApi } from '../api.js';
import { contaAtual } from '../auth.js';
import { esc, dataBr } from '../util.js';

const semAcento = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function filtrarExames(lista, { texto = '', onda = '', aluno = '' }) {
  const busca = semAcento(texto);
  return lista
    .filter(e => (!onda || e.onda === onda) && (!aluno || e.nomeAluno === aluno)
      && (!busca || semAcento(e.nomePaciente).includes(busca) || semAcento(e.codigoPaciente).includes(busca)))
    .sort((a, b) => (a.dataExame !== b.dataExame ? (a.dataExame < b.dataExame ? 1 : -1) : a.recebidoEm < b.recebidoEm ? 1 : -1));
}

export function opcoesDe(lista, campo) {
  return [...new Set(lista.map(e => e[campo]).filter(Boolean))].sort();
}

const vazio = v => (v === '' || v === null || v === undefined ? '—' : esc(String(v).replace('.', ',')));

export async function render(container, ctx) {
  const rodape = '<button type="button" class="btn-sec" id="btn-voltar">Voltar</button>';
  const telaSimples = texto => {
    container.innerHTML = `<section class="cartao"><h1>Exames</h1><p class="sub">${esc(texto)}</p>${rodape}</section>`;
    container.querySelector('#btn-voltar').addEventListener('click', () => ctx.navegar('professor'));
  };
  if (!ctx.conta || ctx.conta.perfil !== 'professor') return telaSimples('Acesso restrito aos professores.');
  if (!navigator.onLine) return telaSimples('É preciso internet para esta área.');

  container.innerHTML = `<section class="cartao"><h1>Exames</h1><p class="sub" id="estado" role="status">Carregando…</p><div id="corpo"></div>${rodape}</section>`;
  const estado = container.querySelector('#estado');
  container.querySelector('#btn-voltar').addEventListener('click', () => ctx.navegar('professor'));

  const conta = (await contaAtual()) || ctx.conta;
  let exames;
  try {
    exames = await chamar('listarExames', {}, conta.token);
  } catch (e) {
    if (!estado.isConnected) return;
    if (e instanceof ErroApi && e.codigo === 'SESSAO') {
      container.innerHTML = `<section class="cartao"><h1>Exames</h1><p class="erro-texto">Sua sessão venceu. Entre de novo.</p>
        <button type="button" class="btn-pri" id="btn-login">Ir para o login</button></section>`;
      container.querySelector('#btn-login').addEventListener('click', () => ctx.navegar('login', { email: conta.email }));
      return;
    }
    estado.outerHTML = `<div class="erro-texto">${esc(e instanceof ErroApi && e.codigo !== 'REDE' ? e.mensagem : 'Sem conexão com o servidor. Tente de novo.')}</div>`;
    return;
  }
  if (!estado.isConnected) return;

  const filtros = { texto: '', onda: '', aluno: '', ...(ctx.parametros.filtros || {}) };
  const seletor = (nome, rotulo, opcoes) => `<label class="campo"><span>${rotulo}</span><select data-filtro="${nome}"><option value="">Todos</option>${
    opcoes.map(o => `<option${o === filtros[nome] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  container.querySelector('#corpo').innerHTML = `<div class="filtros-exames">
      <label class="campo"><span>Nome ou código</span><input type="search" data-filtro="texto" value="${esc(filtros.texto)}" autocomplete="off"></label>
      ${seletor('onda', 'Onda', opcoesDe(exames, 'onda'))}${seletor('aluno', 'Aluno', opcoesDe(exames, 'nomeAluno'))}</div>
    <ul class="lista lista-exames" id="lista"></ul>`;
  const listaEl = container.querySelector('#lista');

  function desenhar() {
    const visiveis = filtrarExames(exames, filtros);
    estado.textContent = `${visiveis.length} de ${exames.length} ${exames.length === 1 ? 'exame' : 'exames'}`;
    listaEl.innerHTML = visiveis.map((e, i) => `<li class="item-exame"><button type="button" class="item-exame-corpo" data-i="${i}" data-id="${esc(e.idExame)}">
      <span><strong>${esc(e.nomePaciente || 'Sem nome')}</strong> · ${esc(e.codigoPaciente)}</span>
      <span class="sub">${esc(dataBr(e.dataExame))} · ${esc(e.nomeAluno || 'aluno não encontrado')} · onda ${esc(e.onda || '—')}</span>
      <span class="sub">IPV ${vazio(e.IPV_pct)}% · ISG ${vazio(e.ISG_pct)}% · PS média ${vazio(e.PS_media)} · Lesões ICDAS ${vazio(e.ICDAS_lesoes)}</span>
      <span>${e.temPdf ? '<span class="selo selo-ok">PDF no Drive</span>' : '<span class="selo selo-espera">PDF pendente</span>'}</span>
      <span class="abrir-ficha">Ver ficha ›</span></button></li>`).join('') || '<li class="sub">Nenhum exame encontrado.</li>';
  }
  container.querySelectorAll('[data-filtro]').forEach(el => el.addEventListener('input', () => {
    filtros[el.dataset.filtro] = el.value;
    desenhar();
  }));
  listaEl.addEventListener('click', ev => {
    const b = ev.target.closest('[data-id]');
    if (b) ctx.navegar('ficha', { idExame: b.dataset.id, voltar: 'professor-exames', guardar: false, filtros: { ...filtros } });
  });
  desenhar();
}
