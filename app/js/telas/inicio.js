// Tela inicial: atalhos, contador de exames, rascunhos, cópia de segurança e saída.
import { gerarBackup, itensDaFila } from '../fila.js';
import { contarMeusExames } from '../meus-exames.js';
import { listarPorEmail } from '../db.js';
import { sair } from '../auth.js';
import { prontoOffline } from '../offline.js';
import { CONFIG } from '../config.js';
import { esc } from '../util.js';


export function textoConfirmarSaida(n) {
  const resto = 'continuam guardados e serão enviados quando você (ou esta conta) entrar de novo com internet. Sair mesmo assim?';
  return n === 1
    ? 'Há 1 exame aguardando envio neste aparelho. Ele continua guardado e será enviado quando você (ou esta conta) entrar de novo com internet. Sair mesmo assim?'
    : `Há ${n} exames aguardando envio neste aparelho. Eles ${resto}`;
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
  el.textContent = pronto ? 'Pronto para usar sem internet ✓' : 'Preparando o uso sem internet…';
  if (!pronto) setTimeout(() => { if (el.isConnected) mostrarEstadoOffline(el); }, 2000);
}

export async function render(container, ctx) {
  const { conta } = ctx;
  const [{ total, naOnda }, rascunhos] = await Promise.all([
    contarMeusExames(conta.email), listarPorEmail('rascunhos', conta.email),
  ]);
  const professor = conta.perfil === 'professor';

  container.innerHTML = `
    <section class="cartao">
      <h1>Olá, ${esc(conta.nome)}</h1>
      <p class="contador" id="contador">Meus exames: ${total} (${naOnda} nesta onda)</p>
      <p class="estado-offline" id="estado-offline" role="status" hidden></p>
      ${conta.desativado ? '<div class="erro-texto">Sua conta foi desativada. Envie o que estiver guardado e fale com o professor.</div>' : ''}
    </section>
    <section class="cartao grade-inicio">
      <button type="button" class="btn-pri btn-grande largo" data-ir="novo-exame">Novo exame</button>
      <button type="button" class="btn-sec btn-grande" data-ir="meus-exames">Meus exames</button>
      ${professor ? '<button type="button" class="btn-sec btn-grande" data-ir="professor">Área do professor</button>' : ''}
    </section>
    ${rascunhos.length ? `<section class="cartao"><h2>Exames em andamento</h2>
      <ul class="lista">${rascunhos.map(r => `<li><span>${esc(r.codigoPaciente || 'Paciente não escolhido')} · ${esc(r.dataExame || '')}</span>
        <button type="button" class="btn-sec btn-pequeno" data-continuar="${esc(r.idExame)}">Continuar</button></li>`).join('')}</ul></section>` : ''}
    <section class="cartao rodape-inicio">
      <button type="button" class="btn-sec" id="btn-backup">Baixar cópia de segurança</button>
      <button type="button" class="btn-sec btn-perigo" id="btn-sair">Sair</button>
    </section>`;

  mostrarEstadoOffline(container.querySelector('#estado-offline'));
  container.querySelectorAll('[data-ir]').forEach(b => b.addEventListener('click', () => ctx.navegar(b.dataset.ir)));
  container.querySelectorAll('[data-continuar]').forEach(b =>
    b.addEventListener('click', () => ctx.navegar('exame', { idExame: b.dataset.continuar })));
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
