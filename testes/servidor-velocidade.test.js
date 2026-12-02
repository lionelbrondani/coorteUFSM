// Velocidade do servidor: quantas idas aos serviços do Google cada pedido faz (no Apps Script, cada uma custa tempo).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarServidor } from '../tools/carregar-servidor.js';
import { exameDeTeste } from './apoio.js';
import { contarServicos } from './apoio-contagem.js';

const T0 = Date.parse('2027-03-10T12:00:00Z');

// Professor, aluno, 1 paciente e 1 exame enviado (como em servidor-exames.test.js).
function cenario() {
  const s = carregarServidor({ agora: T0 });
  s.chamar('naoExiste', {});
  const codigo = s.avaliar("criarPrimeiroProfessor('prof@exemplo.com', 'Profa. Ana')");
  const prof = s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'p' }).dados;
  const c = s.chamar('criarUsuario', { nome: 'Beto', email: 'beto@exemplo.com', perfil: 'aluno' }, prof.token).dados;
  const aluno = s.chamar('ativarConta', { email: 'beto@exemplo.com', codigo: c.codigo, senhaDerivada: 'a' }).dados;
  const paciente = s.chamar('cadastrarPaciente', { paciente: { nome: 'Maria Silva', nascimento: '2012-03-15', sexo: 'F' } }, prof.token).dados.codigo;
  const envio = exameDeTeste({ idExame: 'EXAME2345ABC', idEnvio: 'envio-0001', idUsuario: aluno.usuario.idUsuario, codigoPaciente: paciente });
  assert.equal(s.chamar('enviarExame', { envio }, aluno.token).ok, true);
  const contador = contarServicos(s);
  return { s, prof, aluno, contador };
}

// Leitura de antes (uma leitura por coluna), para comparar a saída de lerColunas_.
const LER_COLUNAS_REFERENCIA = `(function (sh, nomes) {
  const n = sh.getLastRow();
  if (n < 2) return [];
  const cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const blocos = nomes.map(function (nome) { const c = cab.indexOf(nome); return c < 0 ? null : sh.getRange(2, c + 1, n - 1, 1).getValues(); });
  const saida = [];
  for (let i = 0; i < n - 1; i++) {
    const o = { _linha: i + 2 };
    let vazia = true;
    nomes.forEach(function (nome, k) { const v = blocos[k] ? texto_(blocos[k][i][0]) : ''; if (v !== '') vazia = false; o[nome] = v; });
    if (!vazia) saida.push(o);
  }
  return saida;
})`;

// Leitura de antes (cabeçalho e dados separados), para comparar a saída de lerTabela_.
const LER_TABELA_REFERENCIA = `(function (sh) {
  const n = sh.getLastRow();
  if (n < 2) return [];
  const cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const valores = sh.getRange(2, 1, n - 1, cab.length).getValues();
  const saida = [];
  valores.forEach(function (linha, i) {
    if (linha.every(function (v) { return v === '' || v == null; })) return;
    const o = { _linha: i + 2 };
    cab.forEach(function (c, j) { o[c] = texto_(linha[j]); });
    saida.push(o);
  });
  return saida;
})`;

test('sincronizar abre cada planilha uma vez', () => {
  const { s, aluno, contador } = cenario();
  contador.zerar();
  assert.equal(s.chamar('sincronizar', {}, aluno.token).ok, true);
  assert.equal(contador.contagem.openById, 2, 'aberturas de planilha');
  assert.ok(contador.contagem.getValues <= 13, `leituras: ${contador.contagem.getValues}`);
});

test('lerTabela_ lê a aba numa leitura só', () => {
  const { s, contador } = cenario();
  s.chamar('naoExiste', {});
  const referencia = s.avaliar(`${LER_TABELA_REFERENCIA}(abaSistema_('Pacientes'))`);
  contador.zerar();
  const linhas = s.avaliar("lerTabela_(abaSistema_('Pacientes'))");
  assert.equal(contador.contagem.getValues, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(linhas)), JSON.parse(JSON.stringify(referencia)));
  assert.equal(linhas[0]._linha, 2);
});

test('lerColunas_ devolve o mesmo que coluna a coluna', () => {
  const { s, contador } = cenario();
  s.chamar('naoExiste', {});
  const nomes = JSON.stringify(['idExame', 'recebidoEm', 'IPV_pct', 'naoExiste', 'atual']);
  const referencia = s.avaliar(`${LER_COLUNAS_REFERENCIA}(abaColetas_(), ${nomes})`);
  contador.zerar();
  const linhas = s.avaliar(`lerColunas_(abaColetas_(), ${nomes})`);
  // idExame e atual (colunas 1 e 3) num bloco; recebidoEm (16) fica a 12 colunas, além da lacuna de 10; IPV_pct no fim.
  assert.equal(contador.contagem.getValues, 4, 'cabeçalho + 3 blocos');
  assert.deepEqual(JSON.parse(JSON.stringify(linhas)), JSON.parse(JSON.stringify(referencia)));
  assert.equal(linhas.length, 1);
  assert.equal(linhas[0].idExame, 'EXAME2345ABC');
  assert.equal(linhas[0].naoExiste, '');
});

const MIN = 60 * 1000;
const DIA = 24 * 3600 * 1000;
const sessoes = s => s.avaliar("lerTabela_(abaSistema_('Sessoes'))");
const sessaoDe = (s, idUsuario) => sessoes(s).filter(x => x.idUsuario === idUsuario);

test('pedido dentro de 1 hora não regrava a sessão', () => {
  const { s, aluno, contador } = cenario();
  s.relogio.definir(T0 + 10 * MIN);
  contador.zerar();
  assert.equal(s.chamar('sincronizar', {}, aluno.token).ok, true);
  assert.equal(contador.contagem.lock, 0, 'trava');
  assert.equal(contador.contagem.flush, 0, 'flush');
  assert.equal(contador.contagem.setValues, 0, 'gravações');
  assert.equal(sessaoDe(s, aluno.usuario.idUsuario)[0].ultimoUso, new Date(T0).toISOString());
});

test('pedido depois de 1 hora renova a sessão', () => {
  const { s, aluno } = cenario();
  const agora = T0 + 61 * MIN;
  s.relogio.definir(agora);
  assert.equal(s.chamar('sincronizar', {}, aluno.token).ok, true);
  const sessao = sessaoDe(s, aluno.usuario.idUsuario)[0];
  assert.equal(sessao.ultimoUso, new Date(agora).toISOString());
  assert.equal(sessao.expiraEm, new Date(agora + 30 * DIA).toISOString());
});

test('sincronizar com exame: 2 aberturas e no máximo 11 leituras, sem trava', () => {
  const { s, aluno, contador } = cenario();
  s.relogio.definir(T0 + 10 * MIN);
  contador.zerar();
  assert.equal(s.chamar('sincronizar', {}, aluno.token).ok, true);
  assert.equal(contador.contagem.openById, 2, 'aberturas');
  assert.ok(contador.contagem.getValues <= 11, `leituras: ${contador.contagem.getValues}`);
  assert.equal(contador.contagem.lock, 0, 'trava');
});

test('renovação acha a linha pelo tokenHash mesmo se as linhas mudaram', () => {
  const { s, prof, aluno } = cenario();
  assert.equal(s.chamar('login', { email: 'prof@exemplo.com', senhaDerivada: 'p' }).ok, true); // 3ª sessão
  s.avaliar("abaSistema_('Sessoes').deleteRow(2)"); // some a sessão da ativação do professor: as outras sobem uma linha
  const antes = sessoes(s);
  assert.equal(antes.length, 2);
  const agora = T0 + 2 * 60 * MIN;
  s.relogio.definir(agora);
  s.avaliar(`renovarSessao_(sha256Hex_(${JSON.stringify(aluno.token)}))`);
  const depois = sessoes(s);
  const doAluno = depois.filter(x => x.idUsuario === aluno.usuario.idUsuario)[0];
  assert.equal(doAluno._linha, 2);
  assert.equal(doAluno.ultimoUso, new Date(agora).toISOString());
  const outra = depois.filter(x => x.idUsuario === prof.usuario.idUsuario)[0];
  assert.deepEqual(outra, antes.filter(x => x.idUsuario === prof.usuario.idUsuario)[0], 'a outra sessão não mudou');
});
