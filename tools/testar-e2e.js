// Teste ponta a ponta: nenhum exame se perde offline e reenviar nunca duplica.
// Sobe o servidor local com um banco próprio (test-results/banco-e2e.json), dirige o app no Edge e
// confere COLETAS. Sai com código ≠ 0 em qualquer falha.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pbkdf2Sync } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { carregarServidor } from './carregar-servidor.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arquivoBanco = path.join(raiz, 'test-results', 'banco-e2e.json');
const LIMITE_TOTAL_MS = Number(process.env.E2E_TIMEOUT_MS) || 150000;

const EMAIL_PROF = 'professor@e2e.teste';
const EMAIL_ALUNO = 'aluno@e2e.teste';
const SENHA_PROF = 'senha-prof-1';
const SENHA_ALUNO = 'senha-aluno-1';

const passo = (n, texto) => console.log(`[${n}] ${texto}`);
const pausa = ms => new Promise(r => setTimeout(r, ms));

function portaLivre() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

// Mesma derivação de app/js/auth.js (PBKDF2-SHA256, 100 mil voltas).
const derivar = (email, senha) =>
  pbkdf2Sync(senha, 'coorte-ufsm:' + email.trim().toLowerCase(), 100000, 32, 'sha256').toString('hex');

async function api(base, acao, dados, token) {
  const res = await fetch(base + '/api', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ acao, token, dados }),
  });
  return res.json();
}

async function apiOk(base, acao, dados, token) {
  const r = await api(base, acao, dados, token);
  assert.equal(r.ok, true, `${acao} falhou: ${JSON.stringify(r)}`);
  return r.dados;
}

// Lê o banco persistido (somente leitura) com o servidor real carregado.
function lerBanco() {
  const { ctx, gas } = carregarServidor({
    armazenamento: { carregar: () => JSON.parse(readFileSync(arquivoBanco, 'utf8')), salvar: () => {} },
  });
  return {
    coletas: ctx.lerTabela_(ctx.abaColetas_()),
    recebidos: ctx.lerTabela_(ctx.abaSistema_('Recebidos')),
    fichas: ctx.lerTabela_(ctx.abaSistema_('Fichas')),
    arquivos: gas.arquivos(),
  };
}

async function aguardarServidor(base, processo) {
  for (let i = 0; i < 100; i++) {
    if (processo.exitCode !== null) throw new Error('O servidor local encerrou antes de ficar pronto.');
    try { if ((await fetch(base + '/api')).ok) return; } catch { /* ainda subindo */ }
    await pausa(100);
  }
  throw new Error('O servidor local não ficou pronto a tempo.');
}

async function principal() {
  let temporizador = null;
  let acabou = false; // depois do estouro, o corpo não deve deixar processos novos para trás
  let servidor = null;
  let navegador = null;
  const encerrar = () => {
    try { if (servidor && servidor.exitCode === null) servidor.kill(); } catch { /* já encerrado */ }
  };

  const corpo = async () => {
    // 1. Banco limpo, professor (com o servidor parado) e depois o servidor.
    mkdirSync(path.dirname(arquivoBanco), { recursive: true });
    rmSync(arquivoBanco, { force: true });
    const env = { ...process.env, BANCO: arquivoBanco };
    const criado = spawnSync(process.execPath, ['tools/servidor-local.js', '--primeiro-professor', EMAIL_PROF, 'Professor E2E'],
      { cwd: raiz, env, encoding: 'utf8' });
    assert.equal(criado.status, 0, 'Falha ao criar o professor: ' + criado.stderr);
    const codigoProf = (criado.stdout.match(/Código de acesso:\s*(\S+)/) || [])[1];
    assert.ok(codigoProf, 'Código do professor não encontrado na saída.');

    const porta = await portaLivre();
    const base = `http://127.0.0.1:${porta}`;
    servidor = spawn(process.execPath, ['tools/servidor-local.js'], { cwd: raiz, env: { ...env, PORT: String(porta) }, stdio: 'ignore' });
    await aguardarServidor(base, servidor);
    if (acabou) throw new Error('encerrado');

    const prof = await apiOk(base, 'ativarConta', { email: EMAIL_PROF, codigo: codigoProf, senhaDerivada: derivar(EMAIL_PROF, SENHA_PROF) });
    const aluno = await apiOk(base, 'criarUsuario', { nome: 'Aluno E2E', email: EMAIL_ALUNO, perfil: 'aluno' }, prof.token);
    assert.ok(aluno.codigo, 'Código do aluno ausente.');
    passo(1, `servidor em ${base} com banco limpo; professor e aluno criados`);

    navegador = await chromium.launch({ channel: 'msedge', headless: true });
    if (acabou) { await navegador.close(); throw new Error('encerrado'); }
    const contexto = await navegador.newContext({ viewport: { width: 1024, height: 768 }, serviceWorkers: 'allow' });
    contexto.setDefaultTimeout(15000);
    let pagina = await contexto.newPage();
    const errosPagina = [];
    const vigiar = p => p.on('pageerror', e => errosPagina.push(e.message));
    vigiar(pagina);

    // 2. Primeiro acesso do aluno e service worker.
    await pagina.goto(base + '/');
    await pagina.click('[data-aba=primeiro]');
    await pagina.fill('form [name=email]', EMAIL_ALUNO);
    await pagina.fill('form [name=codigo]', aluno.codigo);
    await pagina.fill('form [name=senha]', SENHA_ALUNO);
    await pagina.fill('form [name=confirma]', SENHA_ALUNO);
    await pagina.click('form button[type=submit]');
    await pagina.waitForSelector('#contador');
    await pagina.evaluate(() => navigator.serviceWorker.ready);
    await pagina.reload(); // a página só passa a ser controlada pelo service worker depois de recarregar
    await pagina.waitForFunction(() => !!navigator.serviceWorker.controller);
    await pagina.waitForSelector('#contador');
    passo(2, 'primeiro acesso feito; service worker ativo e controlando a página');

    // 3 e 4. Offline, recarrega e confere que o app abriu.
    await contexto.setOffline(true);
    await pagina.reload();
    await pagina.waitForSelector('#contador');
    assert.match(await pagina.textContent('h1'), /OLÁ, ALUNO!/);
    passo(3, 'modo avião ligado e página recarregada');
    passo(4, 'o app abriu offline (tela inicial com o nome do aluno)');

    // 5. Exame completo com paciente provisório.
    await pagina.click('[data-ir=novo-exame]');
    await pagina.waitForSelector('#btn-novo, #form-novo');
    if (await pagina.locator('#btn-novo').count()) await pagina.click('#btn-novo');
    await pagina.fill('#form-novo [name=nome]', '=Teste E2E');
    await pagina.fill('#form-novo [name=nascimento]', '2012-05-20');
    await pagina.click('#form-novo [type=submit]');
    await pagina.waitForSelector('#abas');
    const aba = id => pagina.click(`#abas [data-aba=${id}]`);

    // Identificação
    await pagina.waitForSelector('[data-numero=peso]');
    await pagina.fill('[data-numero=peso]', '45,5');
    await pagina.fill('[data-numero=altura]', '150');
    await pagina.click('[data-orto="0"]');
    if (await pagina.locator('[data-texto=examinador]').count()) await pagina.fill('[data-texto=examinador]', 'Aluno E2E');
    else {
      await pagina.selectOption('[data-pessoa=examinador]', '__outro__');
      await pagina.fill('[data-outro=examinador]', 'Aluno E2E');
    }
    // Dentes: 17 ausente (um toque: presente -> ausente)
    await aba('dentes');
    await pagina.click('[data-dente="17"]');
    assert.match(await pagina.getAttribute('[data-dente="17"]', 'aria-label'), /ausente/);
    // 35 trocado pelo decíduo 75; molares não têm a troca
    assert.equal(await pagina.locator('[data-deciduo="36"]').count(), 0);
    await pagina.click('[data-deciduo="35"]');
    assert.equal(await pagina.textContent('[data-dente="35"] .dente-num'), '75');
    // Supragengival: 2 sítios de IPV
    await aba('supra');
    await pagina.waitForSelector('.botao-quadrante.ativo[data-quadrante="1"]', { timeout: 5000 }).catch(() => assert.fail('o Supragengival não abriu no Q1'));
    assert.equal(await pagina.locator('.supra-q[data-chave="21_V_M"]').count(), 0, 'no Q1 só aparecem os dentes do Q1');
    await pagina.click('[data-quadrante="todos"]');
    await pagina.waitForSelector('.botao-quadrante.ativo[data-quadrante="todos"]');
    const letra = chave => pagina.textContent(`.supra-q[data-chave="${chave}"]`);
    for (const chave of ['16_V_D', '16_V_V', '16_V_M', '16_P_P', '21_V_M', '46_L_L']) assert.equal(await letra(chave), chave.slice(-1), 'letra ' + chave);
    await pagina.click('.supra-q[data-chave="16_V_D"]');
    assert.equal(await letra('16_V_D'), 'D', 'a letra continua na casa marcada');
    await pagina.click('.supra-q[data-chave="16_V_M"]');
    // A logo do topo leva ao início na hora, sem perder a marca que ainda esperava ser gravada.
    await pagina.click('#topo-marca');
    await pagina.waitForSelector('[data-continuar]');
    await pagina.click('[data-continuar]');
    await pagina.waitForSelector('#abas');
    await aba('supra');
    await pagina.waitForSelector('.supra-q[data-chave="16_V_M"].marcado', { timeout: 5000 }).catch(() => assert.fail('marca perdida ao sair pela logo'));
    // Subgengival (abre no Q1): 6 sítios (16 e 15, vestibular; 17 ausente é pulado), com SS no primeiro; depois o 7º (14 V D)
    await aba('sub');
    await pagina.waitForSelector('.botao-quadrante.ativo[data-quadrante="1"]', { timeout: 5000 }).catch(() => assert.fail('o Subgengival não abriu no Q1'));
    const valores = [3, 2, 1, 1, 2, 0, 4, 3, 1, 2, 0, 1];
    for (const [i, v] of valores.entries()) {
      await pagina.click(`.sub-tecla.principal[data-v="${v}"]`);
      if (i === 1) { // PS e NIC do 1º sítio digitados: o cursor está na casa SS dele; os números seguintes pulam a SS
        assert.equal(await pagina.locator('.sub-c.cursor[data-linha=SS]').count(), 1, 'cursor na casa SS');
        assert.match(await pagina.textContent('.sub-tecla[data-acao=ss]'), /16 V D/);
        await pagina.click('.sub-tecla[data-acao=ss]');
      }
    }
    assert.equal(await pagina.locator('.sub-metade').first().locator('.sub-rotulo').allTextContents().then(t => t.filter(Boolean).join(' ')), 'PS NIC SS');
    // PS do sítio seguinte (14 V D); troca para o Q2 e volta ao Q1: o cursor continua no NIC dele e nada some.
    await pagina.click('.sub-tecla.principal[data-v="2"]');
    await pagina.click('[data-quadrante="2"]');
    await pagina.waitForSelector('.botao-quadrante.ativo[data-quadrante="2"]');
    await pagina.click('[data-quadrante="1"]');
    await pagina.waitForSelector('.sub-c.cursor[data-linha=NIC][aria-label="NIC dente 14 Vestibular D"]', { timeout: 5000 })
      .catch(() => assert.fail('cursor perdido ao trocar de quadrante'));
    assert.equal(await pagina.textContent('.sub-c[data-linha=PS][aria-label="PS dente 14 Vestibular D"]'), '2');
    assert.equal(await pagina.textContent('.sub-c[data-linha=PS][aria-label="PS dente 16 Vestibular D"]'), '3');
    await pagina.click('.sub-tecla.principal[data-v="1"]'); // NIC do 14 V D: 7 sítios completos
    await pagina.click('[data-quadrante="3"]');
    await pagina.waitForSelector('.botao-quadrante.ativo[data-quadrante="3"]');
    assert.ok((await pagina.locator('.sub-num').allTextContents()).includes('75'), 'decíduo 75 no Q3');
    await pagina.click('[data-quadrante="todos"]');
    await pagina.waitForSelector('.botao-quadrante.ativo[data-quadrante="todos"]');
    assert.equal(await pagina.locator('.sub-faixa').count(), 4, 'boca toda com as 4 faixas');
    // ICDAS: 1 face (oclusal do 16, escore 2)
    await aba('icdas');
    await pagina.waitForSelector('.botao-quadrante.ativo[data-quadrante="1"]', { timeout: 5000 }).catch(() => assert.fail('o ICDAS não abriu no Q1'));
    assert.equal(await pagina.locator('.icdas-dente[data-dente="21"]').count(), 0, 'no Q1 só aparecem os dentes do Q1');
    await pagina.click('.icdas > h2 [data-legenda]');
    await pagina.waitForSelector('.icdas-legenda');
    assert.match(await pagina.textContent('.icdas-legenda'), /sombreamento em dentina/);
    await pagina.click('.icdas-legenda [data-fechar-legenda]');
    assert.equal(await pagina.locator('.icdas-legenda').count(), 0, 'legenda fechada');
    await pagina.locator('.icdas-dente[data-dente="16"] polygon[data-face="O"]').click({ force: true });
    await pagina.click('.icdas-folha [data-legenda]'); // a lupa do editor abre a legenda sem fechar o editor
    await pagina.waitForSelector('.icdas-legenda');
    await pagina.click('.icdas-legenda [data-fechar-legenda]');
    assert.equal(await pagina.locator('.icdas-folha').count(), 1, 'o editor continua aberto');
    await pagina.click('.chip[data-s="2"]');
    await pagina.click('.icdas-folha .btn-pri[data-fechar]');
    // Voltar do celular no meio do exame: pergunta antes de sair; Ficar mantém o exame aberto.
    await pagina.evaluate(() => history.back());
    await pagina.waitForSelector('#dialogo-sair:not([hidden])', { timeout: 5000 }).catch(() => assert.fail('o voltar não perguntou'));
    assert.match(await pagina.textContent('#dialogo-sair'), /Tem certeza que quer sair do app\?/);
    await pagina.click('#btn-ficar');
    await pagina.waitForSelector('#dialogo-sair', { state: 'hidden' });
    assert.equal(await pagina.locator('#abas').count(), 1, 'continua no exame');
    // Espera gravar no aparelho
    await pagina.waitForFunction(() => /Salvo no aparelho/.test(document.querySelector('#estado-salvo')?.textContent || ''));
    passo(5, 'exame preenchido (identificação, dente 17 ausente, 2 IPV, 7 sítios com 1 SS, 1 face ICDAS)');

    // 6. Fecha e reabre a página: o rascunho continua.
    await pagina.close();
    pagina = await contexto.newPage();
    vigiar(pagina);
    await pagina.goto(base + '/');
    await pagina.waitForSelector('[data-continuar]');
    await pagina.click('[data-continuar]');
    await pagina.waitForSelector('#abas');
    await pagina.click('#abas [data-aba=dentes]');
    assert.match(await pagina.getAttribute('[data-dente="17"]', 'aria-label'), /ausente/);
    await pagina.click('#abas [data-aba=supra]');
    await pagina.waitForSelector('.supra-q[data-chave="16_V_D"].marcado', { timeout: 5000 }).catch(() => assert.fail('IPV do rascunho perdido'));
    await pagina.click('#abas [data-aba=sub]');
    await pagina.waitForSelector('.sub-c.com-ss', { timeout: 5000 }).catch(() => assert.fail('SS do rascunho perdido'));
    assert.equal(await pagina.locator('.sub-c.com-ss').count(), 1);
    await pagina.click('#abas [data-aba=icdas]');
    await pagina.waitForSelector('.icdas-dente[data-dente="16"] polygon[data-face="O"]');
    assert.ok(await pagina.getAttribute('.icdas-dente[data-dente="16"] polygon[data-face="O"]', 'style'), 'ICDAS do rascunho perdido');
    passo(6, 'página fechada e reaberta: o rascunho continua com os dados');

    // 7. Envia (offline) e confere o contador da fila.
    await pagina.click('#abas [data-aba=revisar]');
    await pagina.click('#btn-enviar');
    await pagina.waitForSelector('#barra-fila:not([hidden])');
    assert.equal((await pagina.textContent('#barra-fila-texto')).trim(), '1 exame aguardando envio');
    // Cópia do envio guardado na fila do aparelho (para o passo 10).
    const item = await pagina.evaluate(() => new Promise((resolve, reject) => {
      const p = indexedDB.open('coorte');
      p.onerror = () => reject(p.error);
      p.onsuccess = () => {
        const r = p.result.transaction('fila').objectStore('fila').getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      };
    }));
    assert.equal(item.length, 1, 'A fila do aparelho deveria ter 1 item.');
    const envio = item[0].envio;
    passo(7, '"1 exame aguardando envio" na barra da fila');

    // 7b. Exame começado por engano: excluído na tela inicial, com confirmação.
    await pagina.waitForSelector('#contador');
    await pagina.click('[data-ir=novo-exame]');
    await pagina.waitForSelector('#btn-novo, #form-novo');
    if (await pagina.locator('#btn-novo').count()) await pagina.click('#btn-novo');
    await pagina.fill('#form-novo [name=nome]', 'Excluir E2E');
    await pagina.fill('#form-novo [name=nascimento]', '2012-05-20');
    await pagina.click('#form-novo [type=submit]');
    await pagina.waitForSelector('#abas');
    await pagina.click('#topo-marca');
    await pagina.waitForSelector('[data-excluir]', { timeout: 5000 }).catch(() => assert.fail('sem o botão Excluir no exame em andamento'));
    let pergunta = '';
    pagina.once('dialog', d => { pergunta = d.message(); d.accept(); });
    await pagina.click('[data-excluir]');
    await pagina.waitForSelector('.aviso:has-text("Exame excluído.")');
    assert.match(pergunta, /^Excluir o exame em andamento de P-/);
    assert.equal(await pagina.locator('[data-continuar]').count(), 0, 'o exame em andamento sumiu');
    passo('7b', 'exame começado por engano excluído na tela inicial');

    // 8. Volta a rede e espera a fila zerar.
    await contexto.setOffline(false);
    const botaoAgora = pagina.locator('#btn-enviar-agora');
    if (await botaoAgora.isVisible()) await botaoAgora.click().catch(() => {});
    try {
      await pagina.waitForSelector('#barra-fila', { state: 'hidden', timeout: 30000 });
    } catch {
      if (await botaoAgora.isVisible()) await botaoAgora.click();
      await pagina.waitForSelector('#barra-fila', { state: 'hidden', timeout: 30000 });
    }
    passo(8, 'rede de volta: a fila zerou');

    // 9. Confere COLETAS no banco do servidor.
    let { coletas, recebidos } = lerBanco();
    assert.equal(coletas.length, 1, `COLETAS deveria ter 1 linha, tem ${coletas.length}`);
    const linha = coletas[0];
    assert.equal(Number(linha.IPV_16_V_D), 1, 'IPV_16_V_D');
    assert.equal(Number(linha.IPV_16_V_M), 1, 'IPV_16_V_M');
    assert.equal(Number(linha.DENTE_17), 0, 'DENTE_17');
    assert.equal(Number(linha.DENTE_35), 2, 'DENTE_35 (decíduo)');
    assert.equal(Number(linha.SS_16_V_D), 1, 'SS_16_V_D');
    assert.equal(Number(linha.pacienteProvisorio), 1, 'pacienteProvisorio');
    assert.equal(String(linha.idExame), envio.idExame);
    const sitios = Object.keys(envio.sub.ps);
    assert.equal(sitios.length, 7, 'o envio deveria ter 7 sítios de PS');
    const comSS = Object.keys(envio.sub.ss);
    assert.equal(comSS.length, 1, 'o envio deveria ter 1 SS');
    assert.equal(Number(linha['SS_' + comSS[0]]), 1, 'SS_' + comSS[0]);
    for (const s of sitios) {
      assert.equal(Number(linha['PS_' + s]), envio.sub.ps[s], 'PS_' + s);
      assert.equal(Number(linha['NIC_' + s]), envio.sub.nic[s], 'NIC_' + s);
    }
    assert.equal(String(linha.ICDAS_16_O), '2', 'ICDAS_16_O');
    assert.ok(recebidos.some(r => r.idEnvio === envio.idEnvio && r.resultado === 'gravado'), 'Recebidos sem "gravado"');
    passo(9, `COLETAS conferida (IPV_16_V_D=1, DENTE_17=0, SS_${comSS[0]}=1, pacienteProvisorio=1, ICDAS_16_O=2)`);

    // 10. Reenvia o mesmo envio pela API: continua 1 linha.
    const sessao = await apiOk(base, 'login', { email: EMAIL_ALUNO, senhaDerivada: derivar(EMAIL_ALUNO, SENHA_ALUNO) });
    const reenvio = await apiOk(base, 'enviarExame', { envio }, sessao.token);
    assert.equal(reenvio.repetido, true, 'O reenvio deveria vir como repetido.');
    ({ coletas, recebidos } = lerBanco());
    assert.equal(coletas.length, 1, `Depois do reenvio COLETAS tem ${coletas.length} linhas`);
    passo(10, 'reenvio do mesmo exame: resposta "repetido" e COLETAS continua com 1 linha');

    // 11. A ficha em PDF chegou ao Drive, uma vez só, sem o nome do paciente no arquivo.
    let banco = lerBanco();
    for (let i = 0; i < 100 && banco.fichas.length === 0; i++) { await pausa(200); banco = lerBanco(); }
    assert.equal(banco.fichas.length, 1, 'a ficha não chegou à aba Fichas');
    assert.equal(banco.arquivos.length, 1, 'deveria haver 1 PDF no Drive');
    assert.equal(banco.arquivos[0].nome, `${envio.dataExame}_${envio.codigoPaciente}_${envio.idExame}.pdf`);
    assert.equal(banco.arquivos[0].bytes.subarray(0, 5).toString(), '%PDF-');
    assert.equal(banco.fichas[0].idExame, envio.idExame);
    passo(11, `PDF no Drive: ${banco.arquivos[0].nome}`);

    // 12. O aluno revê o exame (pela cópia do aparelho, sem esperar o servidor) e baixa o PDF.
    const casaPs = `td[data-linha="PS"][data-chave="${sitios[0]}"]`;
    const abrirFicha = async p => {
      await p.click('[data-ir=meus-exames]');
      await p.click('[data-i="0"]');
      await p.waitForSelector('#btn-pdf');
    };
    await abrirFicha(pagina);
    assert.equal(await pagina.textContent(casaPs), String(envio.sub.ps[sitios[0]]));
    assert.match(await pagina.textContent('.ficha-dados'), /=Teste E2E/);
    assert.equal(await pagina.getByText('Cópia guardada no aparelho').count(), 1); // abre pela cópia, sem esperar o servidor
    const [download] = await Promise.all([pagina.waitForEvent('download'), pagina.click('#btn-pdf')]);
    assert.equal(download.suggestedFilename(), banco.arquivos[0].nome);
    assert.equal(readFileSync(await download.path()).subarray(0, 5).toString(), '%PDF-');
    passo(12, 'exame enviado aberto da cópia do aparelho; PDF baixado');

    // 13. Sem internet: o mesmo exame abre da cópia do aparelho e o PDF ainda é gerado.
    await contexto.setOffline(true);
    await pagina.reload();
    await pagina.waitForSelector('#contador');
    await abrirFicha(pagina);
    assert.equal(await pagina.textContent(casaPs), String(envio.sub.ps[sitios[0]]));
    assert.equal(await pagina.getByText('Cópia guardada no aparelho').count(), 1);
    const [offline] = await Promise.all([pagina.waitForEvent('download'), pagina.click('#btn-pdf')]);
    assert.equal(readFileSync(await offline.path()).subarray(0, 5).toString(), '%PDF-');
    await contexto.setOffline(false);
    passo(13, 'sem internet: exame aberto da cópia do aparelho e PDF gerado');

    // 14. O professor lista todos e abre o mesmo exame.
    const contextoProf = await navegador.newContext({ viewport: { width: 1024, height: 768 } });
    contextoProf.setDefaultTimeout(15000);
    const pProf = await contextoProf.newPage();
    vigiar(pProf);
    await pProf.goto(base + '/');
    await pProf.fill('form [name=email]', EMAIL_PROF);
    await pProf.fill('form [name=senha]', SENHA_PROF);
    await pProf.click('form button[type=submit]');
    await pProf.click('[data-ir=professor]');
    await pProf.click('[data-ir=professor-exames]');
    await pProf.waitForSelector(`[data-id="${envio.idExame}"]`);
    assert.match(await pProf.textContent(`[data-id="${envio.idExame}"]`), /Aluno E2E/);
    await pProf.click(`[data-id="${envio.idExame}"]`);
    await pProf.waitForSelector('#btn-pdf');
    assert.equal(await pProf.textContent(casaPs), String(envio.sub.ps[sitios[0]]));
    await contextoProf.close();
    passo(14, 'professor listou e abriu o exame do aluno');

    // 15. Sessão vencida (precisaLogin) e sem internet: o app abre na tela inicial, com a faixa, sem voltar ao login.
    await pagina.evaluate(() => new Promise((resolve, reject) => {
      const pedido = indexedDB.open('coorte');
      pedido.onerror = () => reject(pedido.error);
      pedido.onsuccess = () => {
        const t = pedido.result.transaction('contas', 'readwrite');
        const lojas = t.objectStore('contas');
        lojas.getAll().onsuccess = e => e.target.result.forEach(c => lojas.put({ ...c, precisaLogin: true }));
        t.oncomplete = () => { pedido.result.close(); resolve(); };
        t.onerror = () => reject(t.error);
      };
    }));
    await contexto.setOffline(true);
    await pagina.reload();
    await pagina.waitForSelector('#contador');
    await pagina.waitForSelector('#aviso-sessao:not([hidden])');
    await pausa(1500); // dá tempo de o ciclo de sincronização rodar e, se houvesse laço, redirecionar
    assert.equal(await pagina.locator('#contador').count(), 1, 'o app voltou ao login com a sessão vencida offline');
    assert.match(await pagina.textContent('#aviso-sessao-texto'), /Sua sessão venceu/);
    passo(15, 'sessão vencida offline: tela inicial com a faixa "Sua sessão venceu", sem voltar ao login');

    assert.deepEqual(errosPagina, [], 'Erros de JavaScript na página: ' + errosPagina.join(' | '));
    console.log('E2E OK');
  };
  try {
    const estouro = new Promise((_, rejeitar) => {
      temporizador = setTimeout(() => rejeitar(new Error(`tempo esgotado (${LIMITE_TOTAL_MS / 1000} s)`)), LIMITE_TOTAL_MS);
    });
    await Promise.race([corpo(), estouro]);
  } finally {
    acabou = true;
    clearTimeout(temporizador);
    try { if (navegador) await navegador.close(); } catch { /* já fechado */ }
    encerrar();
  }
}

principal().then(() => process.exit(0), e => {
  console.error('E2E FALHOU:', e && e.stack ? e.stack : e);
  process.exit(1);
});
