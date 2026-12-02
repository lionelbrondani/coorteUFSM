// Professor: alunos e professores (lista, criar conta, novo código, desativar).
import { esc } from '../util.js';
import { prepararProfessor, cabecalhoInterno, ligarNavegacao, aviso, mensagemDe, estaAtivo } from './professor-comum.js';

const situacaoDe = u => (estaAtivo(u) ? 'Ativo' : 'Desativado');

export async function render(container, ctx) {
  const p = prepararProfessor(container, ctx, 'Alunos e professores');
  if (!p) return;
  const { api } = p;
  let usuarios = [];
  container.innerHTML = `    <section class="cartao" id="sec-usuarios">${cabecalhoInterno('Alunos e professores')}<div id="av-usuarios"></div><div id="lista-usuarios"><p class="sub">Carregando…</p></div>
      <h2>Novo usuário</h2>
      <form id="form-usuario">
        <label class="campo"><span>Nome</span><input type="text" name="nome" required></label>
        <label class="campo"><span>E-mail</span><input type="email" name="email" required></label>
        <label class="campo"><span>Perfil</span><select name="perfil"><option value="aluno">Aluno</option><option value="professor">Professor</option></select></label>
        <button type="submit" class="btn-pri">Criar usuário</button>
      </form></section>`;
  ligarNavegacao(container, ctx);

  // ---- Usuários ----
  const listaEl = container.querySelector('#lista-usuarios');
  const avUsuarios = container.querySelector('#av-usuarios');

  function desenharUsuarios() {
    listaEl.innerHTML = `<ul class="lista lista-usuarios">
      ${usuarios.map((u, i) => `<li><div class="usuario"><b>${esc(u.nome)}</b><span>${esc(u.email)} · ${esc(u.perfil)} · ${situacaoDe(u)}</span></div>
        <div class="usuario-acoes"><button type="button" class="btn-sec btn-pequeno" data-codigo="${i}">Novo código</button>
        ${estaAtivo(u) && u.idUsuario !== ctx.conta.idUsuario ? `<button type="button" class="btn-sec btn-pequeno btn-perigo" data-desativar="${i}">Desativar</button>` : ''}</div></li>`).join('')}
      </ul>`;
    listaEl.querySelectorAll('[data-codigo]').forEach(b => b.addEventListener('click', async () => {
      const u = usuarios[Number(b.dataset.codigo)];
      if (!window.confirm(`Gerar novo código de acesso para ${u.nome}? O código anterior deixa de valer.`)) return;
      try {
        const r = await api('novoCodigo', { idUsuario: u.idUsuario });
        aviso(avUsuarios, `Código de primeiro acesso de ${esc(u.nome)}: <strong>${esc(r.codigo)}</strong> — também enviado por e-mail, válido por 7 dias`, 'ok');
      } catch (e) { if (!p.sessaoVenceu()) aviso(avUsuarios, esc(mensagemDe(e)), 'erro'); }
    }));
    listaEl.querySelectorAll('[data-desativar]').forEach(b => b.addEventListener('click', async () => {
      const u = usuarios[Number(b.dataset.desativar)];
      if (!window.confirm(`Desativar ${u.nome}? Esta pessoa não poderá mais entrar nem enviar exames.`)) return;
      try {
        await api('desativarUsuario', { idUsuario: u.idUsuario });
        aviso(avUsuarios, `${esc(u.nome)} foi desativado.`, 'ok');
        await carregarUsuarios();
      } catch (e) { if (!p.sessaoVenceu()) aviso(avUsuarios, esc(mensagemDe(e)), 'erro'); }
    }));
  }

  async function carregarUsuarios() {
    try {
      usuarios = await api('listarUsuarios', {});
      desenharUsuarios();
    } catch (e) {
      if (!p.sessaoVenceu()) listaEl.innerHTML = `<div class="erro-texto">${esc(mensagemDe(e))}</div>`;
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
    } catch (e) { if (!p.sessaoVenceu()) aviso(avUsuarios, esc(mensagemDe(e)), 'erro'); }
    if (!p.sessaoVenceu()) botao.disabled = false;
  });

  await carregarUsuarios();
}
