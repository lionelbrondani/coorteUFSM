import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { carregarServidor } from '../tools/carregar-servidor.js';
import { exameDeTeste } from './apoio.js';
import { abrirBanco, obter, gravar, listarPorEmail } from '../app/js/db.js';
import { ativarConta, entrarOnline, registrarUso } from '../app/js/auth.js';
import {
  adicionarAFila, itensDaFila, enviarFila, sincronizar, dadosSincronizados,
  iniciarCicloSincronizacao, gerarBackup, descartarItem,
} from '../app/js/fila.js';

const T0 = Date.parse('2027-03-10T12:00:00Z');
const aguardar = ms => new Promise(r => setTimeout(r, ms));
// Espera uma condição ficar verdadeira (margem generosa, sem depender da velocidade da máquina).
async function ate(condicao, limiteMs = 10000) {
  const fim = Date.now() + limiteMs;
  while (!condicao()) {
    if (Date.now() > fim) throw new Error('Tempo esgotado esperando a condição.');
    await aguardar(5);
  }
}

// Servidor real + fetch ligado a ele; `rede.cai` e `rede.falhar(acao)` simulam falhas.
function cenario() {
  const s = carregarServidor({ agora: T0 });
  s.chamar('naoExiste', {});
  const rede = { cai: false, chamadas: [], falharEm: null };
  globalThis.fetch = async (url, opts) => {
    const { acao, dados, token } = JSON.parse(opts.body);
    rede.chamadas.push({ acao, token, dados });
    if (rede.cai || (rede.falharEm && rede.falharEm(acao, rede.chamadas.length))) throw new TypeError('Failed to fetch');
    return { ok: true, status: 200, text: async () => JSON.stringify(s.chamar(acao, dados, token)) };
  };
  return { s, rede };
}

async function montar() {
  const c = cenario();
  const { s } = c;
  const codigo = s.avaliar("criarPrimeiroProfessor('prof@exemplo.com', 'Profa. Ana')");
  const prof = s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'p' }).dados;
  const paciente = s.chamar('cadastrarPaciente', { paciente: { nome: 'Maria Silva', nascimento: '2012-03-15', sexo: 'F' } }, prof.token).dados.codigo;
  async function aluno(nome, email) {
    const cr = s.chamar('criarUsuario', { nome, email, perfil: 'aluno' }, prof.token).dados;
    return ativarConta(email, cr.codigo, 'senha-' + nome);
  }
  const A = await aluno('Ana', 'ana@exemplo.com');
  const B = await aluno('Beto', 'beto@exemplo.com');
  let n = 0;
  const exame = (conta, extra) => {
    n += 1;
    return exameDeTeste({
      idExame: 'EXAME222222' + 'ABCDEFGHJKLMNPQRSTUV'[n], idEnvio: 'envio-' + conta.email.slice(0, 3) + '-' + n,
      idUsuario: conta.idUsuario, email: conta.email, codigoPaciente: paciente, ...extra,
    });
  };
  return { ...c, prof, paciente, A, B, exame };
}

const recebidos = s => s.avaliar("lerTabela_(abaSistema_('Recebidos'))");
const coletas = s => s.avaliar('lerTabela_(abaColetas_())');

beforeEach(async () => {
  const db = await abrirBanco();
  for (const nome of ['contas', 'rascunhos', 'fila', 'cache']) {
    await new Promise((res, rej) => {
      const t = db.transaction(nome, 'readwrite');
      t.objectStore(nome).clear();
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  }
});

test('adicionarAFila grava o item no formato combinado e itensDaFila ordena por criadoEm', async () => {
  const { A, exame } = await montar();
  const e1 = exame(A), e2 = exame(A);
  await adicionarAFila(e2);
  await adicionarAFila(e1);
  const itens = await itensDaFila(A.email);
  assert.deepEqual(itens.map(i => i.idEnvio), [e2.idEnvio, e1.idEnvio]);
  assert.deepEqual(Object.keys(itens[0]).sort(), ['criadoEm', 'email', 'envio', 'erro', 'idEnvio']);
  assert.equal(itens[0].erro, '');
  assert.equal(itens[0].email, A.email);
  assert.deepEqual(itens[0].envio, e2);
});

test('3 itens, rede cai no 2º → 1 enviado, 2 pendentes, ordem preservada', async () => {
  const { s, rede, A, exame } = await montar();
  const es = [exame(A), exame(A), exame(A)];
  for (const e of es) await adicionarAFila(e);
  rede.chamadas.length = 0;
  rede.falharEm = (acao) => acao === 'enviarExame' && rede.chamadas.filter(c => c.acao === 'enviarExame').length === 2;
  const r = await enviarFila(A);
  assert.deepEqual(r, { enviados: 1, pendentes: 2, erros: 0 });
  assert.deepEqual((await itensDaFila(A.email)).map(i => i.idEnvio), [es[1].idEnvio, es[2].idEnvio]);
  assert.equal(coletas(s).length, 1);
  rede.falharEm = null;
  const r2 = await enviarFila(A);
  assert.deepEqual(r2, { enviados: 2, pendentes: 0, erros: 0 });
  assert.equal(coletas(s).length, 3);
});

test('token vencido com 2 itens → precisaLogin, 2 continuam; depois de entrarOnline, enviarFila envia os 2', async () => {
  const { A, exame } = await montar();
  await adicionarAFila(exame(A));
  await adicionarAFila(exame(A));
  await gravar('contas', { ...(await obter('contas', A.email)), token: 'vencido' });
  const r = await enviarFila(A);
  assert.deepEqual(r, { enviados: 0, pendentes: 2, erros: 0 });
  assert.equal((await obter('contas', A.email)).precisaLogin, true);
  assert.equal((await itensDaFila(A.email)).length, 2);
  assert.ok((await itensDaFila(A.email)).every(i => i.erro === ''));
  const nova = await entrarOnline(A.email, 'senha-Ana');
  const r2 = await enviarFila(nova);
  assert.deepEqual(r2, { enviados: 2, pendentes: 0, erros: 0 });
});

test('contas A e B no mesmo banco: enviarFila(A) envia só os de A, com o token de A', async () => {
  const { s, rede, A, B, exame } = await montar();
  await adicionarAFila(exame(A));
  await adicionarAFila(exame(B));
  await adicionarAFila(exame(A));
  rede.chamadas.length = 0;
  const r = await enviarFila(A);
  assert.deepEqual(r, { enviados: 2, pendentes: 0, erros: 0 });
  assert.ok(rede.chamadas.filter(c => c.acao === 'enviarExame').every(c => c.token === A.token));
  const rec = recebidos(s);
  assert.equal(rec.length, 2);
  assert.ok(rec.every(x => JSON.parse(x.json).idUsuario === A.idUsuario));
  assert.equal((await itensDaFila(B.email)).length, 1);
  assert.equal((await itensDaFila(A.email)).length, 0);
});

test('erro definitivo grava item.erro e não bloqueia os seguintes; reenvio bem-sucedido remove', async () => {
  const { s, A, exame } = await montar();
  const ruim = exame(A, { sub: { ps: { '16_V_D': 13 }, nic: {}, ss: {} } });
  const bom = exame(A);
  await adicionarAFila(ruim);
  await adicionarAFila(bom);
  const r = await enviarFila(A);
  assert.deepEqual(r, { enviados: 1, pendentes: 1, erros: 1 });
  const [item] = await itensDaFila(A.email);
  assert.equal(item.idEnvio, ruim.idEnvio);
  assert.match(item.erro, /\S/);
  assert.equal(coletas(s).length, 1);
  // corrigido no servidor? Aqui o item mantém o envio ruim: continua com erro.
  assert.deepEqual(await enviarFila(A), { enviados: 0, pendentes: 1, erros: 1 });
  // item com erro antigo e envio agora válido: sai da fila.
  await gravar('fila', { ...item, envio: exame(A, { idEnvio: ruim.idEnvio, idExame: 'EXAME9999992' }) });
  assert.deepEqual(await enviarFila(A), { enviados: 1, pendentes: 0, erros: 0 });
});

test('chamadas concorrentes reutilizam a mesma Promise (mesmo e-mail, contas distintas)', async () => {
  const { rede, A, exame } = await montar();
  await adicionarAFila(exame(A));
  rede.chamadas.length = 0;
  const velha = await obter('contas', A.email);
  const [r1, r2] = await Promise.all([enviarFila(A), enviarFila({ ...velha })]);
  assert.deepEqual(r1, r2);
  assert.equal(rede.chamadas.filter(c => c.acao === 'enviarExame').length, 1);
});

test('conta obsoleta não sobrescreve outros campos: SESSAO só muda precisaLogin', async () => {
  const { A, exame } = await montar();
  await adicionarAFila(exame(A));
  const obsoleta = await obter('contas', A.email);
  await gravar('contas', { ...obsoleta, token: 'vencido', nome: 'Nome Novo' });
  await enviarFila(obsoleta);
  const c = await obter('contas', A.email);
  assert.equal(c.precisaLogin, true);
  assert.equal(c.nome, 'Nome Novo');
  assert.equal(c.token, 'vencido');
});

test('enviarFila usa o token do banco, não o do objeto passado', async () => {
  const { rede, A, exame } = await montar();
  await adicionarAFila(exame(A));
  rede.chamadas.length = 0;
  const r = await enviarFila({ ...A, token: 'token-velho-no-objeto' });
  assert.equal(r.enviados, 1);
  assert.equal(rede.chamadas[0].token, A.token);
});

test('registrarUso relê a conta e muda só ultimoUso', async () => {
  const { A } = await montar();
  const obsoleta = await obter('contas', A.email);
  await gravar('contas', { ...obsoleta, precisaLogin: true });
  const r = await registrarUso(obsoleta);
  assert.equal(r.precisaLogin, true);
  assert.ok(r.ultimoUso >= obsoleta.ultimoUso);
  assert.equal((await obter('contas', A.email)).precisaLogin, true);
});

test('sincronizar: envia a fila, grava cache e dadosSincronizados devolve', async () => {
  const { A, exame, paciente } = await montar();
  assert.equal(await dadosSincronizados(A.email), null);
  await adicionarAFila(exame(A));
  const r = await sincronizar(A);
  assert.deepEqual(r.fila, { enviados: 1, pendentes: 0, erros: 0 });
  assert.equal(r.atualizado, true);
  const d = await dadosSincronizados(A.email);
  assert.equal(d.usuario.email, A.email);
  assert.ok(d.pacientes.some(p => p.codigo === paciente));
  assert.equal(d.meusExames.length, 1);
  assert.ok((await obter('cache', `${A.email}:sinc`)));
});

test('sincronizar com precisaLogin não toca na rede', async () => {
  const { rede, A, exame } = await montar();
  await adicionarAFila(exame(A));
  await gravar('contas', { ...(await obter('contas', A.email)), precisaLogin: true });
  rede.chamadas.length = 0;
  const r = await sincronizar(A);
  assert.deepEqual(r, { fila: { enviados: 0, pendentes: 1, erros: 0 }, atualizado: false });
  assert.equal(rede.chamadas.length, 0);
});

test('sincronizar com rede fora devolve atualizado false e mantém o cache antigo', async () => {
  const { rede, A } = await montar();
  await sincronizar(A);
  const antes = await dadosSincronizados(A.email);
  rede.cai = true;
  const r = await sincronizar(A);
  assert.equal(r.atualizado, false);
  assert.deepEqual(await dadosSincronizados(A.email), antes);
});

test('sincronizar com sessão vencida marca precisaLogin', async () => {
  const { A } = await montar();
  await gravar('contas', { ...(await obter('contas', A.email)), token: 'vencido' });
  const r = await sincronizar(A);
  assert.equal(r.atualizado, false);
  assert.equal((await obter('contas', A.email)).precisaLogin, true);
});

test('DESATIVADO: fila vazia apaga cache e marca desativado; com itens mantém tudo', async () => {
  const { s, prof, A, exame } = await montar();
  await sincronizar(A);
  assert.ok(await dadosSincronizados(A.email));
  const idA = A.idUsuario;
  s.chamar('desativarUsuario', { idUsuario: idA }, prof.token);
  assert.equal(s.chamar('sincronizar', {}, A.token).codigo, 'DESATIVADO');
  // com item na fila (e erro definitivo para não ser enviado): mantém
  const ruim = exame(A, { sub: { ps: { '16_V_D': 13 }, nic: {}, ss: {} } });
  await adicionarAFila(ruim);
  const r1 = await sincronizar(A);
  assert.equal(r1.atualizado, false);
  assert.ok(await dadosSincronizados(A.email));
  assert.equal((await obter('contas', A.email)).desativado, false);
  await descartarItem(ruim.idEnvio);
  const r2 = await sincronizar(A);
  assert.equal(r2.atualizado, false);
  assert.equal(await dadosSincronizados(A.email), null);
  assert.equal((await obter('contas', A.email)).desativado, true);
});

test('DESATIVADO depois de exame válido na fila: um sincronizar envia, apaga o cache e marca desativado', async () => {
  const { s, prof, A, exame } = await montar();
  await sincronizar(A);
  assert.ok(await dadosSincronizados(A.email));
  await adicionarAFila(exame(A));
  s.chamar('desativarUsuario', { idUsuario: A.idUsuario }, prof.token);
  const r = await sincronizar(A);
  assert.deepEqual(r, { fila: { enviados: 1, pendentes: 0, erros: 0 }, atualizado: false });
  assert.equal(coletas(s).length, 1);
  assert.equal(await dadosSincronizados(A.email), null);
  assert.equal((await obter('cache', `${A.email}:sinc`)), undefined);
  assert.equal((await obter('contas', A.email)).desativado, true);
});

test('gerarBackup contém fila e rascunhos daquele e-mail e nome em hora local', async () => {
  const { A, B, exame } = await montar();
  const ea = exame(A), eb = exame(B);
  await adicionarAFila(ea);
  await adicionarAFila(eb);
  const rA = exameDeTeste({ idExame: 'RASCUNHO222A', email: A.email, idEnvio: 'r-a' });
  const rB = exameDeTeste({ idExame: 'RASCUNHO222B', email: B.email, idEnvio: 'r-b' });
  await gravar('rascunhos', rA);
  await gravar('rascunhos', rB);
  const { nomeArquivo, conteudo } = await gerarBackup(A.email.toUpperCase());
  assert.match(nomeArquivo, /^coorte-backup-ana@exemplo\.com-\d{8}-\d{4}\.json$/);
  const b = JSON.parse(conteudo);
  assert.equal(b.tipo, 'coorte-backup');
  assert.equal(b.versao, 1);
  assert.equal(b.email, A.email);
  assert.ok(!Number.isNaN(Date.parse(b.geradoEm)));
  assert.deepEqual(b.fila, [ea]);
  assert.deepEqual(b.rascunhos, [rA]);
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  const esperado = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
  assert.ok(nomeArquivo.includes('-' + esperado + '-'));
});

test('importarBackup com o conteúdo do backup grava sem duplicar', async () => {
  const { s, prof, A, exame } = await montar();
  const e1 = exame(A), e2 = exame(A);
  await adicionarAFila(e1);
  await adicionarAFila(e2);
  await enviarFila({ ...A, token: A.token, email: A.email }).then(async () => {
    // reabastece a fila com os mesmos exames (já enviados) para simular o backup
    await adicionarAFila(e1);
    await adicionarAFila(e2);
  });
  const { conteudo } = await gerarBackup(A.email);
  const b = JSON.parse(conteudo);
  assert.equal(b.fila.length, 2);
  const r = s.chamar('importarBackup', { itens: [...b.fila, ...b.rascunhos] }, prof.token).dados;
  assert.ok(r.resultados.every(x => x.ok));
  assert.ok(r.resultados.every(x => x.repetido));
  assert.equal(coletas(s).length, 2);
});

test('descartarItem remove só aquele item', async () => {
  const { A, exame } = await montar();
  const e1 = exame(A), e2 = exame(A);
  await adicionarAFila(e1);
  await adicionarAFila(e2);
  await descartarItem(e1.idEnvio);
  assert.deepEqual((await itensDaFila(A.email)).map(i => i.idEnvio), [e2.idEnvio]);
});

test('ciclo: dispara ao iniciar, por sincronizarAgora e no intervalo só com fila; parar encerra', async () => {
  const { rede, A, exame } = await montar();
  const chamadasSinc = () => rede.chamadas.filter(c => c.acao === 'sincronizar').length;
  rede.chamadas.length = 0;
  const avisos = [];
  const ciclo = iniciarCicloSincronizacao(() => obter('contas', A.email), r => avisos.push(r), { intervaloMs: 20 });
  await ate(() => avisos.length >= 1);
  assert.equal(chamadasSinc(), 1);
  assert.equal(avisos[0].atualizado, true);
  await aguardar(100); // fila vazia: vários intervalos passam sem disparar
  assert.equal(chamadasSinc(), 1);
  await ciclo.sincronizarAgora();
  assert.equal(chamadasSinc(), 2);
  rede.cai = true;
  await adicionarAFila(exame(A));
  await ate(() => chamadasSinc() >= 3); // fila com item: o intervalo dispara
  ciclo.parar();
  await aguardar(60); // deixa terminar um ciclo em andamento
  const n = rede.chamadas.length;
  await aguardar(100);
  assert.equal(rede.chamadas.length, n);
});

test('ciclo: aoAtualizar que lança não derruba o ciclo e o erro é registrado em console.error', async () => {
  const { A } = await montar();
  const original = console.error;
  const registros = [];
  console.error = (...a) => registros.push(a);
  try {
    let lancar = true;
    const recebidos = [];
    const ciclo = iniciarCicloSincronizacao(() => obter('contas', A.email), r => {
      if (lancar) throw new Error('interface quebrou');
      recebidos.push(r);
    }, { intervaloMs: 100000 });
    await ate(() => registros.length >= 1);
    assert.ok(registros[0].some(x => x instanceof Error && x.message === 'interface quebrou'));
    lancar = false;
    const r = await ciclo.sincronizarAgora();
    ciclo.parar();
    assert.equal(r.atualizado, true);
    assert.equal(recebidos.length, 1);
  } finally {
    console.error = original;
  }
});

test('ciclo: erro (falha de banco) chega ao aoAtualizar como { erro }, sem rejeição solta', async () => {
  const { A } = await montar();
  const avisos = [];
  const ciclo = iniciarCicloSincronizacao(async () => { throw new Error('banco quebrou'); }, r => avisos.push(r), { intervaloMs: 1000 });
  await ciclo.sincronizarAgora();
  ciclo.parar();
  assert.ok(avisos.length >= 1);
  assert.ok(avisos.every(a => a.erro instanceof Error && a.erro.message === 'banco quebrou'));
  assert.ok(A);
});

test('I4: um ciclo do intervalo envia a fila de A (atual) e a de B, cada uma com o próprio token', async () => {
  const { s, rede, A, B, exame } = await montar();
  await adicionarAFila(exame(A));
  await adicionarAFila(exame(B));
  await adicionarAFila(exame(B));
  rede.chamadas.length = 0;
  const avisos = [];
  const ciclo = iniciarCicloSincronizacao(() => obter('contas', A.email), r => avisos.push(r), { intervaloMs: 10000 });
  await ate(() => avisos.length >= 1);
  ciclo.parar();
  const envios = rede.chamadas.filter(c => c.acao === 'enviarExame');
  assert.equal(envios.length, 3);
  assert.deepEqual(envios.filter(c => c.token === B.token).length, 2);
  assert.deepEqual(envios.filter(c => c.token === A.token).length, 1);
  const rec = recebidos(s);
  assert.equal(rec.filter(x => x.idUsuario === A.idUsuario).length, 1);
  assert.equal(rec.filter(x => x.idUsuario === B.idUsuario).length, 2);
  assert.equal((await itensDaFila(B.email)).length, 0);
});

test('I4: conta B com sessão vencida ou desativada não é enviada pelo ciclo de A', async () => {
  const { rede, A, B, exame } = await montar();
  await adicionarAFila(exame(B));
  await gravar('contas', { ...(await obter('contas', B.email)), precisaLogin: true });
  rede.chamadas.length = 0;
  const avisos = [];
  const ciclo = iniciarCicloSincronizacao(() => obter('contas', A.email), r => avisos.push(r), { intervaloMs: 10000 });
  await ate(() => avisos.length >= 1);
  ciclo.parar();
  assert.equal(rede.chamadas.filter(c => c.acao === 'enviarExame').length, 0);
  assert.equal((await itensDaFila(B.email)).length, 1);
});

test('ciclo: `depois` roda ao fim, não segura o ciclo, e o erro dele só vai ao console', async () => {
  const { A } = await montar();
  const erros = [];
  const original = console.error;
  console.error = (...a) => erros.push(a);
  let soltar;
  const chamadas = [];
  const ciclo = iniciarCicloSincronizacao(async () => A, () => {}, {
    intervaloMs: 20,
    depois: conta => { chamadas.push(conta.email); return chamadas.length === 1 ? new Promise((_, rej) => { soltar = rej; }) : Promise.resolve(); },
  });
  try {
    await ate(() => chamadas.length >= 1);
    await ciclo.sincronizarAgora(); // não espera o primeiro `depois`, que ainda está pendente
    soltar(new Error('pdf'));
    await ate(() => erros.length >= 1);
    const antes = chamadas.length;
    await ate(() => chamadas.length > antes); // também no intervalo com a fila vazia
  } finally {
    ciclo.parar();
    console.error = original;
  }
});
