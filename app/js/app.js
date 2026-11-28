// Roteador de telas, barra da fila, aviso de nova versão e ciclo de sincronização.
import { contaAtual, exigeSenha, registrarUso } from './auth.js';
import { itensDaFila, iniciarCicloSincronizacao } from './fila.js';
import { pedirPersistencia } from './db.js';

// Cada tela exporta render(container, ctx). Telas de outras tarefas entram aqui.
const TELAS = {
  login: () => import('./telas/login.js'),
  inicio: () => import('./telas/inicio.js'),
  'novo-exame': () => import('./telas/escolher-paciente.js'),
  exame: () => import('./telas/exame.js'),
  'meus-exames': () => import('./telas/meus-exames.js'),
  professor: () => import('./telas/professor.js'),
};

const $ = id => document.getElementById(id);
const estado = { conta: null, sinc: null, pendentes: 0, ordem: 0 };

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
}

function atualizarRede() {
  const online = navigator.onLine;
  $('status-rede').classList.toggle('offline', !online);
  $('status-texto').textContent = online ? 'Online' : 'Sem internet';
}

function montarContexto(parametros) {
  return { conta: estado.conta, navegar, sinc: estado.sinc, avisar, parametros: parametros || {}, entrou, saiu, atualizarBarra };
}

export async function navegar(nome, parametros) {
  const minha = ++estado.ordem;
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
  container.innerHTML = '';
  window.scrollTo(0, 0);
  try {
    await modulo.render(container, montarContexto(parametros));
  } catch (e) {
    console.error(e);
    container.innerHTML = '<section class="cartao"><h1>Algo deu errado</h1><p class="sub">Não foi possível abrir esta tela.</p></section>';
  }
}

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
    const conta = await contaAtual();
    if (conta && conta.precisaLogin && !estado.cobrandoLogin) {
      estado.cobrandoLogin = true;
      estado.conta = conta;
      irParaLogin(conta.email, 'Sua sessão venceu. Entre de novo para enviar os exames guardados.');
    } else if (resultado && resultado.atualizado && document.querySelector('#contador')) {
      navegar('inicio');
    }
  });
}

async function entrou(conta, primeiroAcesso) {
  estado.conta = conta;
  estado.cobrandoLogin = false;
  if (primeiroAcesso || !(await navigator.storage?.persisted?.())) {
    if (!(await pedirPersistencia())) $('aviso-persistencia').hidden = false;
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

async function iniciar() {
  registrarServiceWorker();
  atualizarRede();
  window.addEventListener('online', atualizarRede);
  window.addEventListener('offline', atualizarRede);
  window.addEventListener('beforeunload', e => {
    if (estado.pendentes > 0) { e.preventDefault(); e.returnValue = ''; }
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
  if (conta.precisaLogin) return irParaLogin(conta.email, 'Sua sessão venceu. Entre de novo para enviar os exames guardados.');
  if (exigeSenha(conta, Date.now())) return irParaLogin(conta.email, 'Faz tempo que você não usa o app. Entre de novo com a senha.');
  iniciarSincronizacao();
  await atualizarBarra();
  navegar('inicio');
}

iniciar();
