// Tela inicial: faixa com a saudação e o novo exame, atalhos, rascunhos, cópia de segurança e saída.
import { gerarBackup, itensDaFila } from '../fila.js';
import { contarMeusExames } from '../meus-exames.js';
import { listarPorEmail } from '../db.js';
import { descartarRascunho } from '../exame.js';
import { sair } from '../auth.js';
import { prontoOffline } from '../offline.js';
import { CONFIG } from '../config.js';
import { esc, primeiroNome, linhaDaFaixa, textoContador } from '../util.js';
import { icone, sorriso, linhaNav } from '../icones.js';


export function textoConfirmarSaida(n) {
  const resto = 'continuam guardados e serão enviados quando você (ou esta conta) entrar de novo com internet. Sair mesmo assim?';
  return n === 1
    ? 'Há 1 exame aguardando envio neste aparelho. Ele continua guardado e será enviado quando você (ou esta conta) entrar de novo com internet. Sair mesmo assim?'
    : `Há ${n} exames aguardando envio neste aparelho. Eles ${resto}`;
}

export function textoConfirmarExclusao(codigo) {
  return `Excluir o exame em andamento de ${codigo || 'paciente não escolhido'}? Tudo o que foi lançado nele será apagado deste aparelho e não poderá ser recuperado.`;
}

export function baixarArquivo(nome, conteudo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Diz se já dá para ir a campo; enquanto o app ainda está sendo guardado, confere de novo a cada 2 s.
async function mostrarEstadoOffline(el) {
  if (!('serviceWorker' in navigator)) return;
  const pronto = await prontoOffline({ caches: globalThis.caches, controlador: navigator.serviceWorker.controller, versao: CONFIG.versao });
  if (!el.isConnected) return;
  el.hidden = false;
  el.classList.toggle('pronto', pronto);
  el.innerHTML = pronto ? `${icone('nuvem', 'p')}Pronto para usar sem internet` : 'Preparando o uso sem internet…';
  if (!pronto) setTimeout(() => { if (el.isConnected) mostrarEstadoOffline(el); }, 2000);
}

export async function render(container, ctx) {
  const { conta } = ctx;
  const [{ total, naOnda, onda }, rascunhos] = await Promise.all([
    contarMeusExames(conta.email), listarPorEmail('rascunhos', conta.email),
  ]);
  const professor = conta.perfil === 'professor';
  const nome = primeiroNome(conta.nome);
  container.innerHTML = `
    <section class="faixa-marinho">
      <div class="faixa-bola" aria-hidden="true"></div>
      <div class="faixa-sorriso" aria-hidden="true">${sorriso()}</div>
      <div class="faixa-linha">${esc(linhaDaFaixa(onda))}</div>
      <h1 class="bebas faixa-titulo">${nome ? `OLÁ, ${esc(nome)}!` : 'OLÁ!'}</h1>
      <p class="faixa-resumo" id="contador">${esc(textoContador(total, naOnda, onda))}</p>
      <button type="button" class="btn-branco" data-ir="novo-exame">${icone('mais', 'g')}Novo exame</button>
    </section>
    ${conta.desativado ? '<div class="erro-texto">Sua conta foi desativada. Envie o que estiver guardado e fale com o professor.</div>' : ''}
    <nav class="linhas-nav" aria-label="Atalhos">
      ${linhaNav('meus-exames', 'lista', 'Meus exames', 'Ver os exames e baixar a ficha')}
      ${professor ? linhaNav('professor', 'painel', 'Área do professor', 'Alunos, pacientes e exames') : ''}
    </nav>
    ${rascunhos.length ? `<section class="cartao"><h2>Exames em andamento</h2>
      <ul class="lista">${rascunhos.map(r => `<li><span>${esc(r.codigoPaciente || 'Paciente não escolhido')} · ${esc(r.dataExame || '')}</span>
        <span class="acoes-rascunho"><button type="button" class="btn-sec btn-pequeno btn-perigo" data-excluir="${esc(r.idExame)}">Excluir</button>
        <button type="button" class="btn-sec btn-pequeno" data-continuar="${esc(r.idExame)}">Continuar</button></span></li>`).join('')}</ul></section>` : ''}
    <p class="estado-offline" id="estado-offline" role="status" hidden></p>
    <div class="rodape-inicio">
      <button type="button" class="btn-texto" id="btn-backup">${icone('baixar', 'p')}Cópia de segurança</button>
      <button type="button" class="btn-texto btn-perigo" id="btn-sair">${icone('sair', 'p')}Sair</button>
    </div>`;

  mostrarEstadoOffline(container.querySelector('#estado-offline'));
  container.querySelectorAll('[data-ir]').forEach(b => b.addEventListener('click', () => ctx.navegar(b.dataset.ir)));
  container.querySelectorAll('[data-continuar]').forEach(b =>
    b.addEventListener('click', () => ctx.navegar('exame', { idExame: b.dataset.continuar })));
  // Só rascunhos (exames em andamento): o que está na fila ou já foi enviado não aparece aqui.
  container.querySelectorAll('[data-excluir]').forEach(b => b.addEventListener('click', async () => {
    const rascunho = rascunhos.find(r => r.idExame === b.dataset.excluir);
    if (!rascunho || !window.confirm(textoConfirmarExclusao(rascunho.codigoPaciente))) return;
    try {
      await descartarRascunho(rascunho.idExame);
    } catch {
      ctx.avisar('Não foi possível excluir. Tente de novo.', 'erro');
      return;
    }
    ctx.avisar('Exame excluído.', 'ok');
    await render(container, ctx);
  }));
  container.querySelector('#btn-backup').addEventListener('click', async () => {
    try {
      const { nomeArquivo, conteudo } = await gerarBackup(conta.email);
      baixarArquivo(nomeArquivo, conteudo);
      ctx.avisar('Cópia de segurança baixada.', 'ok');
    } catch {
      ctx.avisar('Não foi possível gerar a cópia de segurança.', 'erro');
    }
  });
  container.querySelector('#btn-sair').addEventListener('click', async () => {
    const n = (await itensDaFila(conta.email)).length;
    if (n > 0 && !window.confirm(textoConfirmarSaida(n))) return;
    await sair();
    ctx.saiu();
  });
}
