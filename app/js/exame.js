// Exame em andamento: criação, rascunho no aparelho, pendências e envio pela fila.
import { CONFIG } from './config.js';
import { dentesPadrao } from './esquema.js';
import * as banco from './db.js';
import * as fila from './fila.js';

const ALFABETO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

// 256 é múltiplo de 32: o resto da divisão não enviesa o sorteio.
function sortear(n) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, b => ALFABETO[b % ALFABETO.length]).join('');
}

export function codigoProvisorio() {
  return `P-${sortear(4)}-${sortear(4)}`;
}

export function hojeLocal(agora = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
}

export function novoExame({ conta, paciente, pacienteNovo, onda }) {
  const agora = new Date();
  return {
    idExame: sortear(12),
    idEnvio: crypto.randomUUID(),
    idUsuario: conta.idUsuario,
    email: conta.email,
    codigoPaciente: paciente ? paciente.codigo : codigoProvisorio(),
    pacienteNovo: paciente ? null : { ...pacienteNovo },
    onda: onda ?? '',
    dataExame: hojeLocal(agora),
    iniciadoEm: agora.toISOString(),
    atualizadoEm: agora.toISOString(),
    gps: undefined,
    examinador: conta.nome || '',
    anotador: '',
    peso: '',
    altura: '',
    aparelhoOrto: '',
    dentes: dentesPadrao(),
    supra: { ipv: {}, isg: {}, frp: {} },
    sub: { ps: {}, nic: {}, ss: {} },
    icdas: {},
    naoRealizadas: {},
    versaoApp: CONFIG.versao,
  };
}

// Último atualizadoEm que esta instância sabe ter no banco (lido ou gravado por ela).
const base = new WeakMap();

// `deps.gravar` existe para os testes simularem falha de gravação.
// Recusa gravar por cima de um rascunho mais novo (instância velha de um exame reaberto).
export async function salvarRascunho(exame, deps = {}) {
  const gravar = deps.gravar || banco.gravar;
  if (!base.has(exame)) base.set(exame, exame.atualizadoEm);
  const guardado = await banco.obter('rascunhos', exame.idExame);
  if (guardado && guardado.atualizadoEm > base.get(exame)) {
    const erro = new Error('O rascunho no aparelho é mais novo que esta cópia.');
    erro.codigo = 'DESATUALIZADO';
    throw erro;
  }
  exame.atualizadoEm = new Date().toISOString();
  await gravar('rascunhos', exame);
  base.set(exame, exame.atualizadoEm);
}

export const rascunhosDe = email => banco.listarPorEmail('rascunhos', email);
export const descartarRascunho = idExame => banco.remover('rascunhos', idExame);

const vazio = v => v === undefined || v === null || String(v).trim() === '';
const temMarca = secao => Object.values(secao || {}).some(m => m && Object.keys(m).length > 0);
const icdasPreenchido = icdas => Object.values(icdas || {}).some(d =>
  Object.values(d || {}).some(c => c && (!vazio(c.s) || !vazio(c.r))));

export function pendencias(exame) {
  const lista = [];
  const nao = exame.naoRealizadas || {};
  if (vazio(exame.peso)) lista.push('Peso não preenchido');
  if (vazio(exame.altura)) lista.push('Altura não preenchida');
  if (vazio(exame.examinador)) lista.push('Examinador não informado');
  if (!temMarca(exame.supra) && !nao.supra) lista.push('Supragengival vazio');
  if (!temMarca(exame.sub) && !nao.sub) lista.push('Subgengival vazio');
  if (!icdasPreenchido(exame.icdas) && !nao.icdas) lista.push('ICDAS vazio');
  return lista;
}

function marcar(e, etapa) {
  const erro = e instanceof Error ? e : new Error(String(e));
  erro.etapa = etapa;
  return erro;
}

// Primeiro a fila; o rascunho só some depois. Se a fila falhar, o rascunho fica.
// `deps.adicionarAFila` existe para os testes simularem falha da fila.
export async function finalizarExame(exame, deps = {}) {
  const adicionar = deps.adicionarAFila || fila.adicionarAFila;
  const envio = { ...exame, gps: exame.gps === undefined ? null : exame.gps, atualizadoEm: new Date().toISOString() };
  // O erro leva `etapa`: 'fila' (nada foi enfileirado) ou 'rascunho' (já está na fila; só o rascunho ficou).
  try { await adicionar(envio); } catch (e) { throw marcar(e, 'fila'); }
  try { await (deps.descartarRascunho || descartarRascunho)(exame.idExame); } catch (e) { throw marcar(e, 'rascunho'); }
}

// Etapas sem pendência (as mesmas regras de pendencias()): ganham o ✓ na aba. Dentes e Revisar não entram.
export function abasConcluidas(exame) {
  const nao = exame.naoRealizadas || {};
  const feitas = new Set();
  if (!vazio(exame.peso) && !vazio(exame.altura) && !vazio(exame.examinador)) feitas.add('identificacao');
  if (temMarca(exame.supra) || nao.supra) feitas.add('supra');
  if (temMarca(exame.sub) || nao.sub) feitas.add('sub');
  if (icdasPreenchido(exame.icdas) || nao.icdas) feitas.add('icdas');
  return feitas;
}
