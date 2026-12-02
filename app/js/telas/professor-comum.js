// Partes comuns da área do professor: permissão, internet, chamadas com a sessão e o caminho de volta ao painel.
import { chamar, ErroApi } from '../api.js';
import { contaAtual } from '../auth.js';
import { esc } from '../util.js';
import { icone } from '../icones.js';

export const estaAtivo = u => !(u.ativo === false || u.ativo === 0 || u.ativo === '0' || u.ativo === '');
export const mensagemDe = e => (e instanceof ErroApi ? e.mensagem : 'Sem conexão com o servidor. Tente de novo.');

// Números da faixa do painel. Lista que não carregou (sem internet, erro, aparelho que nunca sincronizou) vira "—".
export function contagensDoPainel({ exames, usuarios, pacientes }) {
  const n = lista => (Array.isArray(lista) ? String(lista.length) : '—');
  return {
    exames: n(exames),
    alunos: Array.isArray(usuarios) ? String(usuarios.filter(u => u.perfil === 'aluno' && estaAtivo(u)).length) : '—',
    pacientes: n(pacientes),
  };
}

// Topo das telas internas: "‹ Área do professor" e o título.
export function cabecalhoInterno(titulo) {
  return `<button type="button" class="btn-texto voltar-painel" data-ir="professor">${icone('voltar', 'p')}Área do professor</button>
    <h1>${esc(titulo)}</h1>`;
}

export function ligarNavegacao(container, ctx) {
  container.querySelectorAll('[data-ir]').forEach(b => b.addEventListener('click', () => ctx.navegar(b.dataset.ir)));
}

export function aviso(el, texto, tipo) {
  el.innerHTML = texto ? `<div class="${tipo === 'erro' ? 'erro-texto' : 'info-texto'}">${texto}</div>` : '';
}

function telaSimples(container, ctx, titulo, texto, interna) {
  container.innerHTML = `<section class="cartao">${interna ? cabecalhoInterno(titulo) : `<h1>${esc(titulo)}</h1>`}<p class="sub">${esc(texto)}</p>
    ${interna ? '' : `<button type="button" class="btn-sec" data-ir="inicio">${icone('voltar', 'p')}Voltar ao início</button>`}</section>`;
  ligarNavegacao(container, ctx);
}

// Confere permissão e internet (desenhando a mensagem e devolvendo null quando não dá) e devolve a chamada autenticada.
// Sessão vencida troca a tela inteira pelo aviso com o botão de entrar.
export function prepararProfessor(container, ctx, titulo, { interna = true } = {}) {
  if (!ctx.conta || ctx.conta.perfil !== 'professor') { telaSimples(container, ctx, titulo, 'Acesso restrito aos professores.', false); return null; }
  if (!navigator.onLine) { telaSimples(container, ctx, titulo, 'É preciso internet para esta área.', interna); return null; }
  let venceu = false;
  async function api(acao, dados) {
    const conta = (await contaAtual()) || ctx.conta;
    try {
      return await chamar(acao, dados, conta.token);
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'SESSAO' && !venceu) {
        venceu = true;
        container.innerHTML = `<section class="cartao"><h1>${esc(titulo)}</h1><p class="erro-texto">Sua sessão venceu. Entre de novo.</p>
          <button type="button" class="btn-pri" id="btn-login">Ir para o login</button></section>`;
        container.querySelector('#btn-login').addEventListener('click', () => ctx.navegar('login', { email: conta.email }));
      }
      throw e;
    }
  }
  return { api, sessaoVenceu: () => venceu };
}
