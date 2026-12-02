// Professor: importar a cópia de segurança de um aparelho.
import { esc } from '../util.js';
import { prepararProfessor, cabecalhoInterno, ligarNavegacao, aviso, mensagemDe } from './professor-comum.js';
import { lerArquivoBackup, emailDoBackup, rascunhosDoBackup } from '../backup.js';

export async function render(container, ctx) {
  const p = prepararProfessor(container, ctx, 'Importar cópia de segurança');
  if (!p) return;
  const { api } = p;
  container.innerHTML = `    <section class="cartao" id="sec-backup">${cabecalhoInterno('Importar cópia de segurança')}<div id="av-backup"></div>
      <label class="campo"><span>Arquivo .json</span><input type="file" id="arquivo-backup" accept=".json,application/json"></label>
      <div id="previa-backup"></div></section>`;
  ligarNavegacao(container, ctx);

  // ---- Importar cópia de segurança ----
  const avBackup = container.querySelector('#av-backup');
  const previa = container.querySelector('#previa-backup');
  container.querySelector('#arquivo-backup').addEventListener('change', async ev => {
    const arquivo = ev.target.files[0];
    previa.innerHTML = '';
    aviso(avBackup, '');
    if (!arquivo) return;
    let itens;
    let email;
    let nRascunhos = 0;
    try {
      const texto = await arquivo.text();
      itens = lerArquivoBackup(texto);
      email = emailDoBackup(texto);
      nRascunhos = rascunhosDoBackup(texto);
    } catch (e) {
      aviso(avBackup, esc(e.message), 'erro');
      return;
    }
    previa.innerHTML = `<p>${itens.length} ${itens.length === 1 ? 'exame' : 'exames'} na cópia de ${esc(email || 'origem desconhecida')}</p>
      <p class="sub" id="info-rascunhos">${nRascunhos} ${nRascunhos === 1 ? 'rascunho' : 'rascunhos'} na cópia. Rascunhos (exames não finalizados) não são importados: só entram os exames finalizados.</p>
      <button type="button" class="btn-pri" id="btn-importar"${itens.length ? '' : ' disabled'}>Enviar para o servidor</button><div id="resultado-backup"></div>`;
    previa.querySelector('#btn-importar').addEventListener('click', async ev2 => {
      const botao = ev2.target;
      botao.disabled = true;
      try {
        const { resultados } = await api('importarBackup', { itens });
        previa.querySelector('#resultado-backup').innerHTML = `<ul class="lista">${resultados.map(r => {
          const estado = !r.ok ? `erro: ${esc(r.mensagem || r.codigo || 'falhou')}` : (r.repetido ? 'repetido' : 'ok');
          return `<li><span>${esc(r.idEnvio)}</span><strong>${estado}</strong></li>`;
        }).join('')}</ul>`;
      } catch (e) {
        if (!p.sessaoVenceu()) { aviso(avBackup, esc(mensagemDe(e)), 'erro'); botao.disabled = false; }
      }
    });
  });
}
