// Fila de envio, sincronização e cópia de segurança. O exame só sai da fila depois que o servidor confirma.
import { CONFIG } from './config.js';
import { obter, gravar, remover, listarPorEmail, listar } from './db.js';
import { chamar, ErroApi } from './api.js';
import { guardarExame, apagarExamesGuardados, nomeNoAparelho } from './exames-locais.js';

const norm = email => String(email || '').trim().toLowerCase();
const chaveSinc = email => `${email}:sinc`;

let ultimoCriadoEm = 0;

// Instante estritamente crescente (ms), para a ordem da fila não depender do relógio.
function novoCriadoEm() {
  ultimoCriadoEm = Math.max(Date.now(), ultimoCriadoEm + 1);
  return new Date(ultimoCriadoEm).toISOString();
}

function ordenar(itens) {
  return itens.slice().sort((a, b) =>
    a.criadoEm < b.criadoEm ? -1 : a.criadoEm > b.criadoEm ? 1 : a.idEnvio < b.idEnvio ? -1 : 1);
}

// Relê a conta no banco e muda só os campos pedidos (a conta recebida pode estar desatualizada).
async function atualizarConta(email, mudancas) {
  const atual = await obter('contas', email);
  if (!atual) return null;
  const nova = { ...atual, ...mudancas };
  await gravar('contas', nova);
  return nova;
}

export async function adicionarAFila(envio) {
  const item = { idEnvio: envio.idEnvio, email: norm(envio.email), envio, criadoEm: novoCriadoEm(), erro: '' };
  await gravar('fila', item);
  return item;
}

export async function itensDaFila(email) {
  return ordenar(await listarPorEmail('fila', norm(email)));
}

async function contagens(email) {
  const itens = await itensDaFila(email);
  return { pendentes: itens.length, erros: itens.filter(i => i.erro).length };
}

const emAndamento = new Map();

export function enviarFila(conta) {
  const email = norm(conta.email);
  if (!emAndamento.has(email)) {
    const p = processarFila(email, conta).finally(() => emAndamento.delete(email));
    emAndamento.set(email, p);
  }
  return emAndamento.get(email);
}

async function processarFila(email, contaRecebida) {
  let enviados = 0;
  for (const item of await itensDaFila(email)) {
    const conta = (await obter('contas', email)) || contaRecebida;
    try {
      await chamar('enviarExame', { envio: item.envio }, conta.token);
    } catch (e) {
      if (!(e instanceof ErroApi)) throw e;
      if (e.codigo === 'SESSAO') {
        await atualizarConta(email, { precisaLogin: true });
        break;
      }
      if (!e.definitivo) break; // REDE, INTERNO ou qualquer falha que pode passar
      const atual = await obter('fila', item.idEnvio);
      if (atual) await gravar('fila', { ...atual, erro: e.mensagem });
      continue;
    }
    // Cópia para rever sem internet; se não der (aparelho cheio), o exame confirmado sai da fila do mesmo jeito.
    try { await guardarExame(email, item.envio, await nomeNoAparelho(email, item.envio)); } catch { /* o servidor já tem o exame */ }
    await remover('fila', item.idEnvio);
    enviados += 1;
  }
  return { enviados, ...(await contagens(email)) };
}

export async function sincronizar(conta) {
  const email = norm(conta.email);
  const salva = await obter('contas', email);
  if ((salva || conta).precisaLogin) {
    return { fila: { enviados: 0, ...(await contagens(email)) }, atualizado: false };
  }
  const fila = await enviarFila(conta);
  const depois = await obter('contas', email);
  if (depois && depois.precisaLogin) return { fila, atualizado: false };
  try {
    const dados = await chamar('sincronizar', {}, (depois || conta).token);
    await gravar('cache', { chave: chaveSinc(email), dados });
    return { fila, atualizado: true };
  } catch (e) {
    if (!(e instanceof ErroApi)) throw e;
    if (e.codigo === 'SESSAO') {
      await atualizarConta(email, { precisaLogin: true });
    } else if (e.codigo === 'DESATIVADO' && (await itensDaFila(email)).length === 0) {
      await remover('cache', chaveSinc(email));
      await apagarExamesGuardados(email);
      await atualizarConta(email, { desativado: true });
    }
    return { fila, atualizado: false };
  }
}

// Outras contas guardadas no aparelho com exames na fila e sessão ainda válida (spec §8.9): cada uma envia com o próprio token.
async function outrasContasComFila(emailAtual) {
  const atual = norm(emailAtual);
  const saida = [];
  for (const c of await listar('contas')) {
    if (norm(c.email) === atual || c.precisaLogin || c.desativado) continue;
    if ((await itensDaFila(c.email)).length > 0) saida.push(c);
  }
  return saida;
}

async function enviarOutrasFilas(emailAtual) {
  for (const c of await outrasContasComFila(emailAtual)) {
    try { await enviarFila(c); } catch (e) { console.error('Envio da fila de outra conta falhou.', e); }
  }
}

export async function dadosSincronizados(email) {
  const registro = await obter('cache', chaveSinc(norm(email)));
  return registro ? registro.dados : null;
}

export function iniciarCicloSincronizacao(obterConta, aoAtualizar, opcoes = {}) {
  const intervaloMs = opcoes.intervaloMs ?? CONFIG.intervaloSincMs;
  let parado = false;
  let executando = null;

  const avisar = valor => {
    if (parado) return;
    try { aoAtualizar(valor); } catch (e) { console.error('Ciclo de sincronização: a função aoAtualizar lançou um erro.', e); }
  };

  // Trabalho extra ao fim do ciclo (fichas em PDF): nunca é esperado, para não segurar o envio de exames.
  function depois(conta) {
    if (parado || !opcoes.depois) return;
    Promise.resolve().then(() => opcoes.depois(conta)).catch(e => console.error('Trabalho após a sincronização falhou.', e));
  }

  async function executar(soComFila) {
    try {
      const conta = await obterConta();
      if (!conta) return null;
      const minhaFila = (await itensDaFila(conta.email)).length;
      if (soComFila && minhaFila === 0 && (await outrasContasComFila(conta.email)).length === 0) {
        depois(conta);
        return null;
      }
      const resultado = soComFila && minhaFila === 0
        ? { fila: { enviados: 0, pendentes: 0, erros: 0 }, atualizado: false }
        : await sincronizar(conta);
      await enviarOutrasFilas(conta.email);
      avisar(resultado);
      depois(conta);
      return resultado;
    } catch (erro) {
      avisar({ erro });
      return { erro };
    }
  }

  // Um ciclo por vez: os disparos que chegam durante um ciclo aproveitam o que está em curso.
  function disparar(soComFila) {
    if (!executando) executando = executar(soComFila).finally(() => { executando = null; });
    return executando;
  }

  const aoFicarOnline = () => { disparar(false); };
  if (typeof globalThis.addEventListener === 'function') globalThis.addEventListener('online', aoFicarOnline);
  const timer = setInterval(() => { disparar(true); }, intervaloMs);
  disparar(false);

  return {
    sincronizarAgora: () => Promise.resolve(executando).then(() => disparar(false)),
    parar() {
      parado = true;
      clearInterval(timer);
      if (typeof globalThis.removeEventListener === 'function') globalThis.removeEventListener('online', aoFicarOnline);
    },
  };
}

export async function gerarBackup(email) {
  const mail = norm(email);
  const agora = new Date();
  const p = n => String(n).padStart(2, '0');
  const carimbo = `${agora.getFullYear()}${p(agora.getMonth() + 1)}${p(agora.getDate())}-${p(agora.getHours())}${p(agora.getMinutes())}`;
  const itens = await itensDaFila(mail);
  const rascunhos = await listarPorEmail('rascunhos', mail);
  const conteudo = JSON.stringify({
    tipo: 'coorte-backup', versao: 1, geradoEm: agora.toISOString(), email: mail,
    fila: itens.map(i => i.envio), rascunhos,
  });
  return { nomeArquivo: `coorte-backup-${mail}-${carimbo}.json`, conteudo };
}

export function descartarItem(idEnvio) {
  return remover('fila', idEnvio);
}
