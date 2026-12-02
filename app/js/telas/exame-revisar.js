// Aba Revisar: resumos, pendências (apenas avisos) e envio.
import { calcularResumos } from '../resumos.js';
import { pendencias, finalizarExame } from '../exame.js';
import { itensDaFila } from '../fila.js';
import { esc } from '../util.js';

const LINHAS = [
  ['IPV_pct', 'IPV (%)'], ['ISG_pct', 'ISG (%)'], ['FRP_pct', 'FRP (%)'], ['SS_pct', 'Sangramento à sondagem (%)'],
  ['PS_media', 'PS média (mm)'], ['NIC_media', 'NIC médio (mm)'], ['PS4mais', 'Sítios com PS ≥ 4'],
  ['ICDAS_lesoes', 'ICDAS: lesões'], ['ICDAS_ativas', 'ICDAS: ativas'], ['restauradas', 'Restaurações'],
  ['dentesPresentes', 'Dentes examináveis'],
];

export function render(container, ctxExame) {
  const { exame, somenteLeitura, ctx } = ctxExame;
  const resumos = calcularResumos(exame);
  const avisos = pendencias(exame);

  container.innerHTML = `<h2>Revisar</h2>
    <table class="tabela-resumo"><tbody>${LINHAS.map(([k, r]) => `<tr><th>${r}</th><td>${resumos[k] === '' ? '—' : esc(resumos[k])}</td></tr>`).join('')}</tbody></table>
    ${avisos.length ? `<div class="info-texto"><strong>Pendências (não impedem o envio)</strong><ul class="pendencias">${avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div>` : '<p class="ok-texto">Nenhuma pendência.</p>'}
    ${somenteLeitura ? '' : '<button type="button" class="btn-pri btn-grande" id="btn-enviar">Enviar</button>'}`;
  const botao = container.querySelector('#btn-enviar');
  if (!botao) return;

  botao.addEventListener('click', async () => {
    // Enquanto envia, a logo do topo não tira o aluno desta tela (ver destinoDaLogo).
    document.body.dataset.enviando = '1';
    try {
      botao.disabled = true;
      botao.textContent = 'Enviando…';
      let rascunhoFicou = false;
      try {
        try { await ctxExame.salvarAgora(); } catch { /* o que vale é a fila */ }
        await ctxExame.travar();
        await finalizarExame(exame);
      } catch (e) {
        if (e && e.etapa === 'rascunho') {
          rascunhoFicou = true; // já está na fila; só sobrou o rascunho
        } else {
          ctxExame.destravar();
          ctx.avisar('Não foi possível guardar o exame no aparelho. Ele continua em andamento; tente enviar de novo.', 'erro');
          botao.disabled = false;
          botao.textContent = 'Enviar';
          return;
        }
      }
      await ctx.atualizarBarra();
      if (ctx.sinc) {
        try { await ctx.sinc.sincronizarAgora(); } catch { /* fica na fila */ }
      }
      let naFila = true;
      try { naFila = (await itensDaFila(ctx.conta.email)).some(i => i.idEnvio === exame.idEnvio); } catch { /* assume na fila */ }
      await ctx.atualizarBarra();
      if (rascunhoFicou) ctx.avisar('O exame foi guardado para envio, mas o rascunho não pôde ser removido do aparelho. Você pode descartá-lo depois.', 'erro');
      else ctx.avisar(naFila ? 'Exame guardado. Será enviado quando houver internet.' : 'Exame enviado.', naFila ? 'info' : 'ok');
      ctx.navegar('inicio');
    } finally {
      delete document.body.dataset.enviando;
    }
  });
}
