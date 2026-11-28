// Tela inicial: atalhos, contador de exames, rascunhos, cópia de segurança e saída.
import { itensDaFila, dadosSincronizados, gerarBackup } from '../fila.js';
import { listarPorEmail } from '../db.js';
import { sair } from '../auth.js';

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// N = exames já no servidor + fila; M = os dessa lista cuja data começa com o ano da onda.
export function contarExames(dados, itensFila) {
  const enviados = (dados && dados.meusExames) || [];
  const todos = [...enviados, ...itensFila.map(i => i.envio || {})];
  const onda = dados && dados.onda ? String(dados.onda) : '';
  const naOnda = onda ? todos.filter(e => String(e.dataExame || '').startsWith(onda)).length : 0;
  return { total: todos.length, naOnda };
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

export async function render(container, ctx) {
  const { conta } = ctx;
  const [dados, fila, rascunhos] = await Promise.all([
    dadosSincronizados(conta.email), itensDaFila(conta.email), listarPorEmail('rascunhos', conta.email),
  ]);
  const { total, naOnda } = contarExames(dados, fila);
  const professor = conta.perfil === 'professor';

  container.innerHTML = `
    <section class="cartao">
      <h1>Olá, ${esc(conta.nome)}</h1>
      <p class="contador" id="contador">Meus exames: ${total} (${naOnda} nesta onda)</p>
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

  container.querySelectorAll('[data-ir]').forEach(b => b.addEventListener('click', () => ctx.navegar(b.dataset.ir)));
  container.querySelectorAll('[data-continuar]').forEach(b =>
    b.addEventListener('click', () => ctx.navegar('novo-exame', { idExame: b.dataset.continuar })));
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
    await sair();
    ctx.saiu();
  });
}
