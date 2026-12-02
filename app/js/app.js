// Roteador de telas, barra da fila, aviso de nova versão e ciclo de sincronização.
import { contaAtual, exigeSenha, registrarUso } from './auth.js';
import { itensDaFila, iniciarCicloSincronizacao } from './fila.js';
import { enviarFichasPendentes } from './fichas.js';
import { pedirPersistencia } from './db.js';
import { decidirAposSincronizar, textoBannerSessao, precisaAvisoIos, TEXTO_AVISO_IOS, destinoDaLogo } from './roteamento.js';
import { instalarGuardaVoltar } from './voltar.js';

// Cada tela exporta render(container, ctx). Telas de outras tarefas entram aqui.
const TELAS = {
  login: () => import('./telas/login.js'),
  inicio: () => import('./telas/inicio.js'),
  'novo-exame': () => import('./telas/escolher-paciente.js'),
  exame: () => import('./telas/exame.js'),
  'meus-exames': () => import('./telas/meus-exames.js'),
  'professor-exames': () => import('./telas/professor-exames.js'),
  ficha: () => import('./telas/ficha.js'),
  professor: () => import('./telas/professor.js'),
  'professor-usuarios': () => import('./telas/professor-usuarios.js'),
  'professor-pacientes': () => import('./telas/professor-pacientes.js'),
  'professor-backup': () => import('./telas/professor-backup.js'),
};

const $ = id => document.getElementById(id);
// antesDeSair: a tela atual pode registrar uma gravação a fazer antes da troca de tela (o exame grava o rascunho pendente).
const estado = { conta: null, sinc: null, pendentes: 0, ordem: 0, tela: null, cobrandoLogin: false, antesDeSair: null, saindo: false };

export function avisar(texto, tipo = 'info') {
  const no = document.createElement('div');
  no.className = `aviso ${tipo}`;
  no.textContent = texto;
  $('avisos').appendChild(no);
  setTimeout(() => no.remove(), 5000);
}

async function atualizarBarra() {
  const email = estado.conta && estado.conta.email;
  estado.pendentes = email ? (await itensDaFila(email)).length : 0;
  $('barra-fila').hidden = estado.pendentes === 0;
  $('barra-fila-texto').textContent = estado.pendentes === 1
    ? '1 exame aguardando envio' : `${estado.pendentes} exames aguardando envio`;
  atualizarAvisos();
}

// Faixas fixas: sessão vencida (envio pausado, o app continua usável) e aviso do iPhone/iPad fora do app instalado.
function atualizarAvisos() {
  const naLogin = estado.tela === 'login';
  const venceu = !!(estado.conta && estado.conta.precisaLogin) && !naLogin;
  $('aviso-sessao').hidden = !venceu;
  if (venceu) $('aviso-sessao-texto').textContent = textoBannerSessao(estado.pendentes);
  $('aviso-ios').hidden = !(estado.avisoIos && estado.tela !== 'exame');
}

async function recarregarConta() {
  const conta = await contaAtual();
  if (conta) estado.conta = conta;
  return conta;
}

function atualizarRede() {
  const online = navigator.onLine;
  $('status-rede').classList.toggle('offline', !online);
  $('status-texto').textContent = online ? 'Online' : 'Sem internet';
}

function montarContexto(parametros) {
  return {
    conta: estado.conta, navegar, sinc: estado.sinc, avisar, parametros: parametros || {}, entrou, saiu, atualizarBarra,
    antesDeSair: fn => { estado.antesDeSair = fn; },
  };
}

export async function navegar(nome, parametros) {
  const minha = ++estado.ordem;
  const pendente = estado.antesDeSair;
  estado.antesDeSair = null;
  if (pendente) { try { await pendente(); } catch (e) { console.error('Gravação antes de sair', e); } }
  const container = $('tela');
  // Sessão sem uso por mais de 12 h: pede a senha de novo (a fila e os rascunhos ficam).
  if (estado.conta && nome !== 'login') {
    const conta = (await contaAtual()) || estado.conta;
    if (exigeSenha(conta, Date.now())) return irParaLogin(conta.email, 'Faz tempo que você não usa o app. Entre de novo com a senha.');
    estado.conta = await registrarUso(conta);
  }
  let modulo;
  try {
    modulo = await (TELAS[nome] ? TELAS[nome]() : Promise.reject(new Error('sem tela')));
  } catch {
    if (minha !== estado.ordem) return;
    container.innerHTML = `<section class="cartao"><h1>Em construção</h1><p class="sub">Esta tela ainda não está disponível.</p>
      <button type="button" class="btn-pri" id="btn-voltar">Voltar ao início</button></section>`;
    $('btn-voltar').addEventListener('click', () => navegar('inicio'));
    return;
  }
  if (minha !== estado.ordem) return;
  const saiuDoExame = estado.tela === 'exame' && nome !== 'exame';
  estado.tela = nome;
  document.body.classList.toggle('na-login', nome === 'login'); // no login as logos grandes ficam na faixa
  if (saiuDoExame && estado.sinc && estado.conta) enviarFichasPendentes(estado.conta).catch(e => console.error('Fichas pendentes', e));
  atualizarAvisos();
  container.innerHTML = '';
  container.classList.toggle('largo', nome === 'exame' || nome === 'ficha');
  window.scrollTo(0, 0);
  try {
    await modulo.render(container, montarContexto(parametros));
  } catch (e) {
    console.error(e);
    container.innerHTML = '<section class="cartao"><h1>Algo deu errado</h1><p class="sub">Não foi possível abrir esta tela.</p></section>';
  }
}

const CHAVE_AVISO_PERSISTENCIA = 'coorte-aviso-persistencia';

const MOTIVO_SESSAO = 'Sua sessão venceu. Entre de novo para enviar os exames guardados.';

function irParaLogin(email, motivo) {
  pararSincronizacao();
  return navegar('login', { email, motivo });
}

function pararSincronizacao() {
  if (estado.sinc) estado.sinc.parar();
  estado.sinc = null;
}

function iniciarSincronizacao() {
  pararSincronizacao();
  estado.sinc = iniciarCicloSincronizacao(contaAtual, async resultado => {
    await atualizarBarra();
    const conta = await recarregarConta();
    const decisao = decidirAposSincronizar({
      precisaLogin: !!(conta && conta.precisaLogin), online: navigator.onLine, telaAtual: estado.tela, jaCobrou: estado.cobrandoLogin,
    });
    atualizarAvisos();
    if (decisao === 'login') {
      estado.cobrandoLogin = true;
      irParaLogin(conta.email, MOTIVO_SESSAO);
    } else if (decisao === 'nada' && resultado && resultado.atualizado && document.querySelector('#contador')) {
      navegar('inicio');
    }
  }, { depois: conta => (estado.tela === 'exame' ? null : enviarFichasPendentes(conta)) }); // nunca durante um exame
}

async function entrou(conta, primeiroAcesso) {
  estado.conta = conta;
  // Entrada offline com a sessão vencida: o app abre normalmente (banner) e não volta a pedir o login sozinho.
  if (!conta.precisaLogin) estado.cobrandoLogin = false;
  if (primeiroAcesso || !(await navigator.storage?.persisted?.())) {
    if (!(await pedirPersistencia()) && sessionStorage.getItem(CHAVE_AVISO_PERSISTENCIA) !== 'fechado') $('aviso-persistencia').hidden = false;
  }
  iniciarSincronizacao();
  await atualizarBarra();
  navegar('inicio');
}

function saiu() {
  pararSincronizacao();
  estado.conta = null;
  estado.pendentes = 0;
  $('barra-fila').hidden = true;
  $('aviso-sessao').hidden = true;
  navegar('login');
}

function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const mostrar = reg => {
    $('aviso-versao').hidden = false;
    $('btn-atualizar').onclick = () => (reg.waiting || reg.installing)?.postMessage({ tipo: 'pular-espera' });
  };
  navigator.serviceWorker.register('sw.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) mostrar(reg);
    reg.addEventListener('updatefound', () => {
      const novo = reg.installing;
      novo?.addEventListener('statechange', () => {
        if (novo.state === 'installed' && navigator.serviceWorker.controller) mostrar(reg);
      });
    });
  }).catch(e => console.error('Service worker não registrado', e));
  navigator.serviceWorker.addEventListener('message', async e => {
    if (e.data && e.data.tipo === 'nova-versao' && navigator.serviceWorker.controller) mostrar(await navigator.serviceWorker.getRegistration());
  });
  let recarregando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recarregando || !estado.havia) return;
    recarregando = true;
    location.reload();
  });
  estado.havia = !!navigator.serviceWorker.controller;
}

// Diálogo do voltar do celular: Ficar fecha e rearma a guarda; Sair grava e tenta sair (no app instalado, pede mais um voltar).
const TEXTO_SAIR = 'O que você digitou fica guardado no aparelho.';
const TEXTO_SAIR_DE_NOVO = 'Tudo guardado. Toque em voltar mais uma vez para fechar.';

function abrirDialogoSair({ ficar, sair }) {
  const dialogo = $('dialogo-sair');
  const botaoSair = $('btn-sair-app');
  $('dialogo-sair-texto').textContent = TEXTO_SAIR;
  botaoSair.hidden = false;
  botaoSair.disabled = false;
  dialogo.hidden = false;
  $('btn-ficar').onclick = () => {
    dialogo.hidden = true;
    estado.saindo = false;
    ficar();
  };
  botaoSair.onclick = async () => {
    botaoSair.disabled = true;
    if (await sair() === 'ainda-aqui') {
      $('dialogo-sair-texto').textContent = TEXTO_SAIR_DE_NOVO;
      botaoSair.hidden = true;
    }
  };
  $('btn-ficar').focus();
}

async function iniciar() {
  registrarServiceWorker();
  instalarGuardaVoltar({
    janela: window,
    historico: history,
    mostrarDialogo: abrirDialogoSair,
    aoSair: async () => {
      estado.saindo = true; // sem o aviso do navegador de "sair do site?"
      if (!estado.antesDeSair) return;
      try { await estado.antesDeSair(); } catch (e) { console.error('Gravação antes de sair do app', e); }
    },
  });
  estado.avisoIos = precisaAvisoIos({
    userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints, plataforma: navigator.platform,
    standaloneNav: navigator.standalone, standaloneCss: !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches),
  });
  $('aviso-ios-texto').textContent = TEXTO_AVISO_IOS;
  $('btn-sessao-entrar').addEventListener('click', () => {
    if (!estado.conta) return;
    estado.cobrandoLogin = true; // já foi pedido; se a entrada cair para offline, não repetir sozinho
    irParaLogin(estado.conta.email, MOTIVO_SESSAO);
  });
  $('topo-marca').addEventListener('click', e => {
    e.preventDefault();
    const destino = destinoDaLogo({ temConta: !!estado.conta, enviando: document.body.dataset.enviando === '1' });
    if (destino) navegar(destino);
  });
  $('fechar-persistencia').addEventListener('click', () => {
    $('aviso-persistencia').hidden = true;
    try { sessionStorage.setItem(CHAVE_AVISO_PERSISTENCIA, 'fechado'); } catch { /* modo privado: só esconde */ }
  });
  atualizarRede();
  window.addEventListener('online', atualizarRede);
  window.addEventListener('offline', atualizarRede);
  window.addEventListener('beforeunload', e => {
    if (estado.pendentes > 0 && !estado.saindo) { e.preventDefault(); e.returnValue = ''; }
  });
  $('btn-enviar-agora').addEventListener('click', async () => {
    if (!estado.sinc) return;
    const r = await estado.sinc.sincronizarAgora();
    await atualizarBarra();
    if (r && r.erro) avisar('Não foi possível enviar agora. Tente de novo com internet.', 'erro');
    else if (estado.pendentes === 0) avisar('Tudo enviado.', 'ok');
  });

  const conta = await contaAtual();
  if (!conta) return navegar('login');
  estado.conta = conta;
  if (exigeSenha(conta, Date.now())) return irParaLogin(conta.email, 'Faz tempo que você não usa o app. Entre de novo com a senha.');
  // Sessão vencida só pausa o envio: com internet pede o login uma vez; sem internet entra direto, com o banner.
  if (decidirAposSincronizar({ precisaLogin: !!conta.precisaLogin, online: navigator.onLine, telaAtual: null }) === 'login') {
    estado.cobrandoLogin = true;
    return irParaLogin(conta.email, MOTIVO_SESSAO);
  }
  iniciarSincronizacao();
  await atualizarBarra();
  navegar('inicio');
}

iniciar();
