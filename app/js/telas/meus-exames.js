// Meus exames: enviados (última sincronização) e os que esperam na fila do aparelho.
import { listaMeusExames } from '../meus-exames.js';
import { descartarItem } from '../fila.js';
import { esc, dataBr } from '../util.js';
import { icone } from '../icones.js';

const vazio = v => (v === '' || v === null || v === undefined ? '—' : String(v));

function selo(item) {
  if (item.situacao === 'enviado') return '<span class="selo selo-ok">Enviado</span>' + (item.pdfPendente ? ' <span class="selo selo-espera">PDF pendente</span>' : '');
  if (item.situacao === 'erro') return `<span class="selo selo-erro">Erro: ${esc(item.erro)}</span>`;
  return '<span class="selo selo-espera">Aguardando envio</span>';
}

function resumoHtml(r) {
  return `<dl class="resumo-indices">
    <dt>IPV</dt><dd>${esc(vazio(r.IPV_pct))}%</dd>
    <dt>ISG</dt><dd>${esc(vazio(r.ISG_pct))}%</dd>
    <dt>PS (média)</dt><dd>${esc(vazio(r.PS_media))}</dd>
    <dt>Lesões ICDAS</dt><dd>${esc(vazio(r.ICDAS_lesoes))}</dd></dl>`;
}

export async function render(container, ctx) {
  const lista = await listaMeusExames(ctx.conta.email);

  function desenhar() {
    container.innerHTML = `<section class="cartao"><h1>Meus exames</h1>
      ${lista.length ? `<ul class="lista lista-exames">${lista.map((e, i) => `<li class="item-exame">
        <button type="button" class="item-exame-corpo" data-i="${i}">
          <span><strong>${esc(e.codigoPaciente)}</strong>${e.nomePaciente ? ' · ' + esc(e.nomePaciente) : ''}</span>
          <span class="sub">${esc(dataBr(e.dataExame))}</span> <span>${selo(e)}</span><span class="abrir-ficha">${icone('pdf', 'p')}Ver ficha</span></button>
        ${e.situacao === 'erro' ? `<button type="button" class="btn-sec btn-pequeno btn-perigo" data-descartar="${i}">Descartar</button>` : ''}
        ${e.situacao === 'enviado' ? resumoHtml(e.resumo) : ''}</li>`).join('')}</ul>`
        : '<p class="sub">Nenhum exame ainda.</p>'}
      <button type="button" class="btn-texto" id="btn-inicio">${icone('voltar', 'p')}Voltar ao início</button></section>`;

    container.querySelector('#btn-inicio').addEventListener('click', () => ctx.navegar('inicio'));
    container.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => {
      const e = lista[Number(b.dataset.i)];
      ctx.navegar('ficha', { idExame: e.idExame, voltar: 'meus-exames' });
    }));
    container.querySelectorAll('[data-descartar]').forEach(b => b.addEventListener('click', async () => {
      const e = lista[Number(b.dataset.descartar)];
      if (!window.confirm(`O servidor recusou este exame: ${e.erro}\nSe você descartar, ele será apagado deste aparelho. Continuar?`)) return;
      if (!window.confirm('Esta ação não pode ser desfeita. Descartar mesmo assim?')) return;
      await descartarItem(e.idEnvio);
      ctx.atualizarBarra();
      await render(container, ctx);
    }));
  }
  desenhar();
}
