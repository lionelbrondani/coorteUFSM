// Área mínima do professor: usuários, cadastro de paciente e importação de cópia de segurança.
import { chamar, ErroApi } from '../api.js';
import { contaAtual } from '../auth.js';
import { lerArquivoBackup, emailDoBackup, rascunhosDoBackup } from '../backup.js';
import { esc } from '../util.js';

const CAMPOS_PACIENTE = [
  ['nome', 'Nome *', 'text', true], ['nascimento', 'Nascimento *', 'date', true],
  ['whatsapp', 'WhatsApp', 'tel'], ['responsavel', 'Responsável', 'text'],
  ['telefoneResponsavel', 'Telefone do responsável', 'tel'], ['escola', 'Escola', 'text'],
  ['turma', 'Turma', 'text'], ['endereco', 'Bairro', 'text'],
];

const situacaoDe = u => (u.ativo === false || u.ativo === 0 || u.ativo === '0' || u.ativo === '' ? 'Desativado' : 'Ativo');
const estaAtivo = u => situacaoDe(u) === 'Ativo';

function aviso(el, texto, tipo) {
  el.innerHTML = texto ? `<div class="${tipo === 'erro' ? 'erro-texto' : 'info-texto'}">${texto}</div>` : '';
}

function telaSimples(container, ctx, titulo, texto) {
  container.innerHTML = `<section class="cartao"><h1>${esc(titulo)}</h1><p class="sub">${esc(texto)}</p>
    <button type="button" class="btn-sec" id="btn-inicio">Voltar ao início</button></section>`;
  container.querySelector('#btn-inicio').addEventListener('click', () => ctx.navegar('inicio'));
}

export async function render(container, ctx) {
  if (!ctx.conta || ctx.conta.perfil !== 'professor') return telaSimples(container, ctx, 'Área do professor', 'Acesso restrito aos professores.');
  if (!navigator.onLine) return telaSimples(container, ctx, 'Área do professor', 'É preciso internet para esta área.');

  let usuarios = [];
  let sessaoVenceu = false;

  // Chamada autenticada com o token atual da conta; sessão vencida troca a tela inteira.
  async function api(acao, dados) {
    const conta = (await contaAtual()) || ctx.conta;
    try {
      return await chamar(acao, dados, conta.token);
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'SESSAO') {
        sessaoVenceu = true;
        container.innerHTML = `<section class="cartao"><h1>Área do professor</h1><p class="erro-texto">Sua sessão venceu. Entre de novo.</p>
          <button type="button" class="btn-pri" id="btn-login">Ir para o login</button></section>`;
        container.querySelector('#btn-login').addEventListener('click', () => ctx.navegar('login', { email: conta.email }));
      }
      throw e;
    }
  }
  const mensagemDe = e => (e instanceof ErroApi ? e.mensagem : 'Sem conexão com o servidor. Tente de novo.');

  container.innerHTML = `<section class="cartao"><h1>Área do professor</h1>
      <button type="button" class="btn-pri" id="btn-exames">Ver exames</button>
      <button type="button" class="btn-sec" id="btn-inicio">Voltar ao início</button></section>
    <section class="cartao" id="sec-usuarios"><h2>Usuários</h2><div id="av-usuarios"></div><div id="lista-usuarios"><p class="sub">Carregando…</p></div>
      <h2>Novo usuário</h2>
      <form id="form-usuario">
        <label class="campo"><span>Nome</span><input type="text" name="nome" required></label>
        <label class="campo"><span>E-mail</span><input type="email" name="email" required></label>
        <label class="campo"><span>Perfil</span><select name="perfil"><option value="aluno">Aluno</option><option value="professor">Professor</option></select></label>
        <button type="submit" class="btn-pri">Criar usuário</button>
      </form></section>
    <section class="cartao" id="sec-paciente"><h2>Cadastrar paciente</h2><div id="av-paciente"></div>
      <form id="form-paciente">
        ${CAMPOS_PACIENTE.map(([n, rotulo, tipo, obrig]) => `<label class="campo"><span>${rotulo}</span><input type="${tipo}" name="${n}"${obrig ? ' required' : ''}></label>`).join('')}
        <label class="campo"><span>Sexo</span><select name="sexo"><option value="">—</option><option value="F">F</option><option value="M">M</option></select></label>
        <label class="campo"><span>Observações</span><textarea name="observacoes" rows="3"></textarea></label>
        <button type="submit" class="btn-pri">Cadastrar paciente</button>
      </form></section>
    <section class="cartao" id="sec-backup"><h2>Importar cópia de segurança</h2><div id="av-backup"></div>
      <label class="campo"><span>Arquivo .json</span><input type="file" id="arquivo-backup" accept=".json,application/json"></label>
      <div id="previa-backup"></div></section>`;
  container.querySelector('#btn-inicio').addEventListener('click', () => ctx.navegar('inicio'));

  container.querySelector('#btn-exames').addEventListener('click', () => ctx.navegar('professor-exames'));

  // ---- Usuários ----
  const listaEl = container.querySelector('#lista-usuarios');
  const avUsuarios = container.querySelector('#av-usuarios');

  function desenharUsuarios() {
    listaEl.innerHTML = `<div style="overflow-x:auto"><table class="tabela-resumo"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th></th></tr></thead><tbody>
      ${usuarios.map((u, i) => `<tr><td>${esc(u.nome)}</td><td>${esc(u.email)}</td><td>${esc(u.perfil)}</td><td>${situacaoDe(u)}</td>
        <td><button type="button" class="btn-sec btn-pequeno" data-codigo="${i}">Novo código</button>
        ${estaAtivo(u) && u.idUsuario !== ctx.conta.idUsuario ? `<button type="button" class="btn-sec btn-pequeno btn-perigo" data-desativar="${i}">Desativar</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>`;
    listaEl.querySelectorAll('[data-codigo]').forEach(b => b.addEventListener('click', async () => {
      const u = usuarios[Number(b.dataset.codigo)];
      if (!window.confirm(`Gerar novo código de acesso para ${u.nome}? O código anterior deixa de valer.`)) return;
      try {
        const r = await api('novoCodigo', { idUsuario: u.idUsuario });
        aviso(avUsuarios, `Código de primeiro acesso de ${esc(u.nome)}: <strong>${esc(r.codigo)}</strong> — também enviado por e-mail, válido por 7 dias`, 'ok');
      } catch (e) { if (!sessaoVenceu) aviso(avUsuarios, esc(mensagemDe(e)), 'erro'); }
    }));
    listaEl.querySelectorAll('[data-desativar]').forEach(b => b.addEventListener('click', async () => {
      const u = usuarios[Number(b.dataset.desativar)];
      if (!window.confirm(`Desativar ${u.nome}? Esta pessoa não poderá mais entrar nem enviar exames.`)) return;
      try {
        await api('desativarUsuario', { idUsuario: u.idUsuario });
        aviso(avUsuarios, `${esc(u.nome)} foi desativado.`, 'ok');
        await carregarUsuarios();
      } catch (e) { if (!sessaoVenceu) aviso(avUsuarios, esc(mensagemDe(e)), 'erro'); }
    }));
  }

  async function carregarUsuarios() {
    try {
      usuarios = await api('listarUsuarios', {});
      desenharUsuarios();
    } catch (e) {
      if (!sessaoVenceu) listaEl.innerHTML = `<div class="erro-texto">${esc(mensagemDe(e))}</div>`;
    }
  }

  container.querySelector('#form-usuario').addEventListener('submit', async ev => {
    ev.preventDefault();
    const form = ev.target;
    const f = new FormData(form);
    const botao = form.querySelector('button');
    botao.disabled = true;
    try {
      const r = await api('criarUsuario', { nome: f.get('nome').trim(), email: f.get('email').trim(), perfil: f.get('perfil') });
      aviso(avUsuarios, `Código de primeiro acesso: <strong>${esc(r.codigo)}</strong> — também enviado por e-mail, válido por 7 dias`, 'ok');
      form.reset();
      await carregarUsuarios();
    } catch (e) { if (!sessaoVenceu) aviso(avUsuarios, esc(mensagemDe(e)), 'erro'); }
    if (!sessaoVenceu) botao.disabled = false;
  });

  // ---- Paciente ----
  const avPaciente = container.querySelector('#av-paciente');
  container.querySelector('#form-paciente').addEventListener('submit', async ev => {
    ev.preventDefault();
    const form = ev.target;
    const f = new FormData(form);
    const paciente = {};
    for (const [chave, valor] of f.entries()) paciente[chave] = String(valor).trim();
    const botao = form.querySelector('button');
    botao.disabled = true;
    try {
      const r = await api('cadastrarPaciente', { paciente });
      aviso(avPaciente, `Paciente cadastrado. Código: <strong>${esc(r.codigo)}</strong>`, 'ok');
      form.reset();
    } catch (e) { if (!sessaoVenceu) aviso(avPaciente, esc(mensagemDe(e)), 'erro'); }
    if (!sessaoVenceu) botao.disabled = false;
  });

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
        if (!sessaoVenceu) { aviso(avBackup, esc(mensagemDe(e)), 'erro'); botao.disabled = false; }
      }
    });
  });

  await carregarUsuarios();
}
