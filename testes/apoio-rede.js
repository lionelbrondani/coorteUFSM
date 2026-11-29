// Servidor real ligado ao fetch, com contas prontas. `rede.cai` e `rede.falharEm(acao)` simulam falhas.
import assert from 'node:assert/strict';
import { carregarServidor } from '../tools/carregar-servidor.js';
import { exameDeTeste } from './apoio.js';
import { abrirBanco } from '../app/js/db.js';
import { ativarConta } from '../app/js/auth.js';
import { adicionarAFila, sincronizar } from '../app/js/fila.js';

export async function limparBanco() {
  const db = await abrirBanco();
  for (const nome of ['contas', 'rascunhos', 'fila', 'cache']) {
    await new Promise((res, rej) => {
      const t = db.transaction(nome, 'readwrite');
      t.objectStore(nome).clear();
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  }
}

export async function montarRede() {
  const s = carregarServidor({ agora: Date.parse('2027-03-10T12:00:00Z') });
  s.chamar('naoExiste', {});
  const rede = { cai: false, chamadas: [], falharEm: null, alterar: null };
  globalThis.fetch = async (url, opts) => {
    const { acao, dados, token } = JSON.parse(opts.body);
    rede.chamadas.push(acao);
    if (rede.cai || (rede.falharEm && rede.falharEm(acao))) throw new TypeError('Failed to fetch');
    const r = s.chamar(acao, dados, token);
    return { ok: true, status: 200, text: async () => JSON.stringify(rede.alterar ? rede.alterar(acao, r) : r) };
  };
  const codigo = s.avaliar("criarPrimeiroProfessor('prof@exemplo.com', 'Profa. Ana')");
  const prof = s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'p' }).dados;
  const paciente = s.chamar('cadastrarPaciente', { paciente: { nome: 'Maria Silva', nascimento: '2012-03-15', sexo: 'F' } }, prof.token).dados.codigo;
  const aluno = async (nome, email) => {
    const cr = s.chamar('criarUsuario', { nome, email, perfil: 'aluno' }, prof.token).dados;
    return ativarConta(email, cr.codigo, 'senha-' + nome);
  };
  const A = await aluno('Ana', 'ana@exemplo.com');
  const B = await aluno('Beto', 'beto@exemplo.com');
  let n = 0;
  const exame = (conta, extra) => {
    n += 1;
    return exameDeTeste({ idExame: 'EXAME222222' + 'ABCDEFGHJKLMNPQRSTUV'[n], idEnvio: 'envio-' + conta.email.slice(0, 3) + '-' + n,
      idUsuario: conta.idUsuario, email: conta.email, codigoPaciente: paciente,
      sub: { ps: { '16_V_D': 3 }, nic: { '16_V_D': 4 }, ss: {} }, ...extra });
  };
  const enviar = async (conta, extra) => {
    const e = exame(conta, extra);
    await sincronizar(conta); // os nomes dos pacientes já estão no aparelho
    await adicionarAFila(e);
    const r = await sincronizar(conta);
    assert.equal(r.fila.pendentes, 0);
    return e;
  };
  return { s, rede, prof, paciente, A, B, exame, enviar };
}
