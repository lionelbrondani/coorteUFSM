// Login online e offline. A senha derivada nunca é gravada: só o verificador sha256(salLocal + derivada).
import { CONFIG } from './config.js';
import { obter, gravar } from './db.js';
import { chamar } from './api.js';

const norm = email => String(email || '').trim().toLowerCase();
const codificar = texto => new TextEncoder().encode(texto);
const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');

async function sha256Hex(texto) {
  return hex(await globalThis.crypto.subtle.digest('SHA-256', codificar(texto)));
}

export async function derivarSenha(email, senha) {
  const chave = await globalThis.crypto.subtle.importKey('raw', codificar(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 100000, salt: codificar('coorte-ufsm:' + norm(email)) },
    chave, 256);
  return hex(bits);
}

function novoSal() {
  return hex(globalThis.crypto.getRandomValues(new Uint8Array(16)));
}

async function salvarConta(email, resposta, derivada) {
  const salLocal = novoSal();
  const u = resposta.usuario;
  const conta = {
    email,
    idUsuario: u.idUsuario,
    nome: u.nome,
    perfil: u.perfil,
    token: resposta.token,
    verificador: await sha256Hex(salLocal + derivada),
    salLocal,
    ultimoUso: Date.now(),
    precisaLogin: false,
    desativado: false,
  };
  await gravar('contas', conta);
  await definirContaAtual(email);
  return conta;
}

export async function ativarConta(email, codigo, senha) {
  const mail = norm(email);
  const derivada = await derivarSenha(mail, senha);
  const resposta = await chamar('ativarConta', { email: mail, codigo, senhaDerivada: derivada });
  return salvarConta(mail, resposta, derivada);
}

export async function entrarOnline(email, senha) {
  const mail = norm(email);
  const derivada = await derivarSenha(mail, senha);
  const resposta = await chamar('login', { email: mail, senhaDerivada: derivada });
  return salvarConta(mail, resposta, derivada);
}

export async function entrarOffline(email, senha) {
  const mail = norm(email);
  const conta = await obter('contas', mail);
  if (!conta) throw new Error('SENHA_OFFLINE');
  const derivada = await derivarSenha(mail, senha);
  if (await sha256Hex(conta.salLocal + derivada) !== conta.verificador) throw new Error('SENHA_OFFLINE');
  await definirContaAtual(mail);
  return registrarUso(conta);
}

export async function contaAtual() {
  const atual = await obter('cache', 'contaAtual');
  if (!atual || !atual.email) return null;
  return (await obter('contas', atual.email)) || null;
}

export function definirContaAtual(email) {
  return gravar('cache', { chave: 'contaAtual', email: norm(email) });
}

// Só esquece a conta atual: fila e rascunhos continuam no aparelho.
export function sair() {
  return gravar('cache', { chave: 'contaAtual', email: null }).then(() => undefined);
}

export function exigeSenha(conta, agora) {
  return agora - conta.ultimoUso > CONFIG.horasBloqueio * 3600 * 1000;
}

export async function registrarUso(conta) {
  // Relê a conta: a recebida pode estar desatualizada e só ultimoUso deve mudar.
  const atualizada = { ...((await obter('contas', conta.email)) || conta), ultimoUso: Date.now() };
  await gravar('contas', atualizada);
  return atualizada;
}
