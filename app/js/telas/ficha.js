// Tela Ficha: exame completo, somente leitura, com download do PDF.
import { carregarExame } from '../exames-locais.js';
import { baixarFicha } from '../fichas.js';
import { ErroApi } from '../api.js';
import { fichaHtml } from './ficha-html.js';
import { esc } from '../util.js';
import { icone } from '../icones.js';

function mensagem(e) {
  if (e && e.message === 'SEM_COPIA') return 'Este exame precisa de internet para abrir.';
  if (e instanceof ErroApi) return e.mensagem;
  return 'Não foi possível abrir este exame.';
}

export async function render(container, ctx) {
  const { idExame, voltar = 'meus-exames', guardar = true } = ctx.parametros;
  const rodape = `<section class="cartao rodape-inicio"><button type="button" class="btn-sec" id="btn-voltar">${icone('voltar', 'p')}Voltar</button></section>`;
  const ligarVoltar = () => container.querySelector('#btn-voltar').addEventListener('click', () => ctx.navegar(voltar, ctx.parametros.filtros ? { filtros: ctx.parametros.filtros } : undefined));
  container.innerHTML = `<section class="cartao"><h1>Ficha do exame</h1><p class="sub" id="ficha-estado" role="status">Carregando…</p></section>${rodape}`;
  ligarVoltar();
  const estado = container.querySelector('#ficha-estado');

  let dados;
  try {
    dados = await carregarExame(ctx.conta, idExame, { guardar });
  } catch (e) {
    if (estado.isConnected) estado.outerHTML = `<div class="erro-texto">${esc(mensagem(e))}</div>`;
    return;
  }
  if (!estado.isConnected) return; // saiu da tela enquanto carregava
  let { exame, nome, origem } = dados;
  let botao;
  function desenhar() {
    container.innerHTML = `<section class="cartao ficha-topo"><div><h1>Ficha do exame</h1>
        ${origem === 'aparelho' ? '<p class="sub">Cópia guardada no aparelho.</p>' : ''}</div>
        <button type="button" class="btn-pri" id="btn-pdf">${icone('pdf', 'p')}Baixar PDF</button></section>
      ${fichaHtml(exame, { nome })}${rodape}`;
    ligarVoltar();
    const b = botao = container.querySelector('#btn-pdf');
    b.addEventListener('click', async () => {
      b.disabled = true;
      b.textContent = 'Gerando…';
      try {
        await baixarFicha(exame, nome);
      } catch (e) {
        console.error(e);
        ctx.avisar('Não foi possível gerar o PDF. Tente de novo.', 'erro');
      }
      b.disabled = false;
      b.innerHTML = `${icone('pdf', 'p')}Baixar PDF`; // volta com o ícone
    });
  }
  desenhar();

  // Aberta da cópia: o servidor responde depois. O PDF passa a usar os dados dele; a tela só é redesenhada se o que
  // aparece mudou (correção feita à mão na COLETAS).
  if (dados.atualizacao) dados.atualizacao.then(novo => {
    if (!novo || !botao.isConnected) return;
    const mudou = fichaHtml(novo.exame, { nome: novo.nome }) !== fichaHtml(exame, { nome });
    ({ exame, nome } = novo);
    if (!mudou) return;
    origem = novo.origem;
    desenhar();
    ctx.avisar('Ficha atualizada com os dados do servidor.');
  });
}
