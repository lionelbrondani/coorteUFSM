// Cópia local dos exames já enviados (por conta) e abertura de um exame: fila, servidor ou cópia.
import { obter, gravar, remover, listar, listarPorEmail } from './db.js';
import { chamar, ErroApi } from './api.js';

const norm = email => String(email || '').trim().toLowerCase();
const chaveDe = (email, idExame) => `exame:${norm(email)}:${idExame}`;

export function guardarExame(email, exame, nome) {
  return gravar('cache', { chave: chaveDe(email, exame.idExame), email: norm(email), exame, nome: nome || '' });
}

export async function exameGuardado(email, idExame) {
  const r = await obter('cache', chaveDe(email, idExame));
  return r ? { exame: r.exame, nome: r.nome } : null;
}

export async function apagarExamesGuardados(email) {
  const prefixo = `exame:${norm(email)}:`;
  for (const r of await listar('cache')) {
    if (typeof r.chave === 'string' && r.chave.startsWith(prefixo)) await remover('cache', r.chave);
  }
}

// Nome do paciente conhecido pelo aparelho: o digitado no exame ou o da lista sincronizada.
export async function nomeNoAparelho(email, exame) {
  if (exame.pacienteNovo && exame.pacienteNovo.nome) return exame.pacienteNovo.nome;
  const sinc = await obter('cache', `${norm(email)}:sinc`);
  const p = ((sinc && sinc.dados && sinc.dados.pacientes) || []).find(x => x.codigo === exame.codigoPaciente);
  return (p && p.nome) || '';
}

// Falhas em que o servidor não respondeu sobre o exame: vale a cópia. DADOS é o servidor antigo, sem esta ação.
const USA_COPIA = ['REDE', 'INTERNO', 'SESSAO', 'DADOS'];

export async function carregarExame(conta, idExame, { guardar = true } = {}) {
  const email = norm(conta.email);
  const rascunho = await obter('rascunhos', idExame);
  const local = rascunho && norm(rascunho.email) === email
    ? rascunho
    : ((await listarPorEmail('fila', email)).find(i => i.envio.idExame === idExame) || {}).envio;
  if (local) return { exame: local, nome: await nomeNoAparelho(email, local), origem: 'aparelho' };

  const atual = (await obter('contas', email)) || conta;
  try {
    const r = await chamar('obterExame', { idExame }, atual.token);
    if (guardar) await guardarExame(email, r.exame, r.nomePaciente).catch(() => {});
    return { exame: r.exame, nome: r.nomePaciente, origem: 'servidor' };
  } catch (e) {
    if (!(e instanceof ErroApi) || !USA_COPIA.includes(e.codigo)) throw e;
  }
  const copia = await exameGuardado(email, idExame);
  if (!copia) throw new Error('SEM_COPIA');
  return { ...copia, origem: 'aparelho' };
}
