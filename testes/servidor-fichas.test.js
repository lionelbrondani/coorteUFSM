import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarServidor } from '../tools/carregar-servidor.js';
import { exameDeTeste } from './apoio.js';

const T0 = Date.parse('2027-03-10T12:00:00Z');
const PDF = Buffer.from('%PDF-1.7 teste').toString('base64');

function cenario() {
  const s = carregarServidor({ agora: T0 });
  s.chamar('naoExiste', {});
  const codigo = s.avaliar("criarPrimeiroProfessor('prof@exemplo.com', 'Profa. Ana')");
  const prof = s.chamar('ativarConta', { email: 'prof@exemplo.com', codigo, senhaDerivada: 'p' }).dados;
  const aluno = nome => {
    const email = nome.toLowerCase() + '@exemplo.com';
    const c = s.chamar('criarUsuario', { nome, email, perfil: 'aluno' }, prof.token).dados;
    return s.chamar('ativarConta', { email, codigo: c.codigo, senhaDerivada: 'a' }).dados;
  };
  const beto = aluno('Beto');
  const carla = aluno('Carla');
  const paciente = s.chamar('cadastrarPaciente', { paciente: { nome: 'Maria Silva', nascimento: '2012-03-15', sexo: 'F' } }, prof.token).dados.codigo;
  const envio = exameDeTeste({ idUsuario: beto.usuario.idUsuario, codigoPaciente: paciente, onda: 2026 });
  assert.equal(s.chamar('enviarExame', { envio }, beto.token).ok, true);
  const salvar = (quem, dados) => s.chamar('salvarFichaPdf', { idExame: 'EXAME2345ABC', pdfBase64: PDF, ...dados }, quem.token);
  const tabela = aba => s.avaliar(`lerTabela_(abaSistema_('${aba}'))`);
  return { s, prof, beto, carla, paciente, salvar, tabela };
}

test('autor salva: arquivo na subpasta da onda, linha em Fichas e temPdf', () => {
  const { s, beto, paciente, salvar, tabela } = cenario();
  const r = salvar(beto);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.dados, { repetido: false });
  const arquivos = s.gas.arquivos();
  assert.equal(arquivos.length, 1);
  assert.equal(arquivos[0].pasta, 'Coorte · Fichas PDF/2026');
  assert.equal(arquivos[0].nome, `2026-11-28_${paciente}_EXAME2345ABC.pdf`);
  assert.equal(Buffer.from(arquivos[0].bytes).toString(), '%PDF-1.7 teste');
  const [ficha] = tabela('Fichas');
  assert.equal(ficha.idExame, 'EXAME2345ABC');
  assert.equal(ficha.codigoPaciente, paciente);
  assert.equal(ficha.onda, '2026');
  assert.equal(ficha.idUsuario, beto.usuario.idUsuario);
  assert.ok(ficha.idArquivo && ficha.link.includes(ficha.idArquivo));
  assert.equal(s.chamar('obterExame', { idExame: 'EXAME2345ABC' }, beto.token).dados.temPdf, true);
});

test('segundo envio é repetido e não cria outro arquivo', () => {
  const { s, beto, salvar, tabela } = cenario();
  salvar(beto);
  assert.deepEqual(salvar(beto).dados, { repetido: true });
  assert.equal(s.gas.arquivos().length, 1);
  assert.equal(tabela('Fichas').length, 1);
});

test('arquivo criado mas linha perdida (queda no meio): reaproveita o arquivo', () => {
  const { s, beto, salvar, tabela } = cenario();
  salvar(beto);
  s.avaliar("abaSistema_('Fichas').deleteRow(2)");
  assert.equal(salvar(beto).ok, true);
  assert.equal(s.gas.arquivos().length, 1);
  assert.equal(tabela('Fichas').length, 1);
});

test('outro aluno é negado, exame inexistente não é encontrado e nada é gravado', () => {
  const { s, beto, carla, salvar, tabela } = cenario();
  assert.equal(salvar(carla).codigo, 'NEGADO');
  assert.equal(salvar(beto, { idExame: 'NAOEXISTE234' }).codigo, 'NAO_ENCONTRADO');
  assert.equal(s.gas.arquivos().length, 0);
  assert.equal(tabela('Fichas').length, 0);
});

test('PDF inválido: vazio, sem assinatura, não texto ou acima de 5 MB', () => {
  const { s, beto, salvar } = cenario();
  const grande = Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(5 * 1024 * 1024)]).toString('base64');
  for (const pdfBase64 of ['', undefined, 42, Buffer.from('nao e pdf').toString('base64'), grande]) {
    assert.equal(salvar(beto, { pdfBase64 }).codigo, 'DADOS');
  }
  assert.equal(s.gas.arquivos().length, 0);
});

test('professor pode salvar a ficha de um aluno', () => {
  const { prof, salvar } = cenario();
  assert.equal(salvar(prof).ok, true);
});

test('autorizarDrive cria a pasta uma vez só', () => {
  const { s } = cenario();
  const a = s.avaliar('autorizarDrive()');
  assert.match(a, /^https:\/\/drive\.google\.com\//);
  assert.equal(s.avaliar('autorizarDrive()'), a);
});

test('nome do paciente não aparece no arquivo nem no Log', () => {
  const { s, beto, salvar, tabela } = cenario();
  salvar(beto);
  assert.ok(!JSON.stringify(s.gas.arquivos().map(a => a.nome)).includes('Maria'));
  assert.ok(!JSON.stringify(tabela('Log')).includes('Maria'));
  assert.equal(tabela('Log').pop().acao, 'salvar ficha');
});

test('o arquivo é criado fora da trava e um envio concorrente não deixa arquivo sobrando', () => {
  const { s, beto, salvar, tabela } = cenario();
  s.avaliar(`(function () {
    globalThis.__emTrava = 0; globalThis.__criadoNaTrava = false;
    const original = comTrava_;
    comTrava_ = function (fn) { __emTrava++; try { return original(fn); } finally { __emTrava--; } };
    const criar = criarArquivoFicha_;
    criarArquivoFicha_ = function (pasta, nome, b) {
      if (__emTrava) __criadoNaTrava = true;
      const a = criar(pasta, nome, b);
      acrescentarObjeto_(abaSistema_('Fichas'), { idExame: 'EXAME2345ABC', idArquivo: 'outro' }); // outro aparelho chegou antes
      return a;
    };
  })()`);
  assert.deepEqual(salvar(beto).dados, { repetido: true });
  assert.equal(s.avaliar('__criadoNaTrava'), false);
  assert.equal(s.gas.arquivos().length, 0);
  assert.equal(tabela('Fichas').length, 1);
});
