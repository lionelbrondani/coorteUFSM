// Tela de entrada: aba "Entrar" (online, com volta para offline) e aba "Primeiro acesso".
import { ativarConta, entrarOnline, entrarOffline } from '../auth.js';
import { listar } from '../db.js';
import { esc } from '../util.js';
import { icone } from '../icones.js';


const MENSAGENS = {
  NEGADO: 'E-mail ou senha incorretos.',
  CODIGO: 'Código inválido, vencido ou já usado. Peça um novo ao professor.',
  DESATIVADO: 'Esta conta foi desativada. Fale com o professor responsável.',
  SENHA_OFFLINE: 'Senha incorreta.',
};

export function mensagemDeErro(e) {
  const codigo = e && (e.codigo || e.message);
  if (MENSAGENS[codigo]) return MENSAGENS[codigo];
  if (codigo === 'REDE') return 'Sem conexão com o servidor. Tente de novo.';
  return (e && e.mensagem) || 'Não foi possível entrar. Tente de novo.';
}

// Online primeiro; sem rede (ou falha de rede), tenta a senha guardada no aparelho.
export async function entrar(email, senha) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return entrarOffline(email, senha);
  try {
    return await entrarOnline(email, senha);
  } catch (e) {
    if (e && e.codigo === 'REDE') return entrarOffline(email, senha);
    throw e;
  }
}

export async function render(container, ctx) {
  const p = ctx.parametros || {};
  let aba = 'entrar';
  let contas = [];
  try { contas = await listar('contas'); } catch { /* sem banco: lista vazia */ }

  function desenhar(erro = '') {
    container.innerHTML = `
      <section class="faixa-marinho login-faixa">
        <div class="faixa-bola" aria-hidden="true"></div>
        <div class="login-logos"><img class="topo-ufsm" src="icones/logo-ufsm.png" alt="Universidade Federal de Santa Maria"><img class="topo-coorte" src="icones/logo-coorte-branca.png" alt="Coorte de Adolescentes"></div>
        <h1 class="login-titulo">Coleta de exames bucais</h1>
      </section>
      <section class="cartao login">
        ${p.motivo ? `<div class="info-texto">${esc(p.motivo)}</div>` : ''}
        <div class="abas" role="tablist">
          <button type="button" data-aba="entrar" class="${aba === 'entrar' ? 'ativo' : ''}">Entrar</button>
          <button type="button" data-aba="primeiro" class="${aba === 'primeiro' ? 'ativo' : ''}">Primeiro acesso</button>
        </div>
        ${erro ? `<div class="erro-texto" role="alert">${esc(erro)}</div>` : ''}
        ${aba === 'entrar' ? formEntrar() : formPrimeiro()}
      </section>`;
    container.querySelectorAll('[data-aba]').forEach(b => b.addEventListener('click', () => { aba = b.dataset.aba; desenhar(); }));
    container.querySelectorAll('[data-conta]').forEach(b => b.addEventListener('click', () => {
      p.email = b.dataset.conta;
      desenhar();
      container.querySelector('[name=senha]').focus();
    }));
    container.querySelector('form').addEventListener('submit', aoEnviar);
  }

  function formEntrar() {
    const lista = contas.length > 1 ? `<div class="lista-contas">${contas.map(c =>
      `<button type="button" class="btn-sec" data-conta="${esc(c.email)}">${esc(c.nome)} (${esc(c.email)})</button>`).join('')}</div>` : '';
    return `${lista}<form autocomplete="on">
      <label class="campo"><span>E-mail</span><input type="email" name="email" autocomplete="username" required value="${esc(p.email || (contas.length === 1 ? contas[0].email : ''))}"></label>
      <label class="campo"><span>Senha</span><input type="password" name="senha" autocomplete="current-password" required></label>
      <button class="btn-pri btn-grande" type="submit">Entrar</button>
    </form>`;
  }

  function formPrimeiro() {
    return `<form autocomplete="off">
      <p class="sub">Use o código de 8 caracteres que o professor enviou ao seu e-mail e crie uma senha.</p>
      <label class="campo"><span>E-mail</span><input type="email" name="email" autocomplete="username" required value="${esc(p.email || '')}"></label>
      <label class="campo"><span>Código de acesso</span><input type="text" name="codigo" autocapitalize="characters" autocomplete="off" maxlength="8" required></label>
      <label class="campo"><span>Crie uma senha (mínimo 6 caracteres)</span><input type="password" name="senha" autocomplete="new-password" minlength="6" required></label>
      <label class="campo"><span>Repita a senha</span><input type="password" name="confirma" autocomplete="new-password" minlength="6" required></label>
      <button class="btn-pri btn-grande" type="submit">Criar conta e entrar</button>
    </form>`;
  }

  async function aoEnviar(evento) {
    evento.preventDefault();
    const f = new FormData(evento.target);
    const botao = evento.target.querySelector('button[type=submit]');
    const email = String(f.get('email')).trim();
    p.email = email;
    if (aba === 'primeiro' && f.get('senha') !== f.get('confirma')) { desenhar('As senhas não são iguais.'); return; }
    botao.disabled = true;
    botao.textContent = 'Aguarde…';
    try {
      const conta = aba === 'entrar'
        ? await entrar(email, String(f.get('senha')))
        : await ativarConta(email, String(f.get('codigo')).trim().toUpperCase(), String(f.get('senha')));
      await ctx.entrou(conta, aba === 'primeiro');
    } catch (e) {
      desenhar(mensagemDeErro(e));
    }
  }

  desenhar();
}
