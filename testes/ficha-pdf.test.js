import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { exameDeTeste } from './apoio.js';
import { dentesPadrao } from '../app/js/esquema.js';
import { gerarFichaPdf, nomeArquivoFicha, modeloDaOnda } from '../app/js/ficha-pdf.js';
import { celula, caixaDente } from '../app/js/ficha-medidas.js';

const modelo = new Uint8Array(readFileSync(new URL('../app/ficha/ficha-2026.pdf', import.meta.url)));

async function itens(bytes, pagina) {
  const tarefa = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  const doc = await tarefa.promise;
  const conteudo = await (await doc.getPage(pagina)).getTextContent();
  const n = doc.numPages;
  await tarefa.destroy();
  return { n, itens: conteudo.items.filter(i => i.str.trim()).map(i => ({ str: i.str.trim(), x: i.transform[4], y: i.transform[5], larg: i.width, t: i.transform })) };
}
const branco = {};
// Só o que foi escrito por cima do modelo.
async function textos(bytes, pagina) {
  if (!branco[pagina]) branco[pagina] = (await itens(modelo, pagina)).itens.map(i => `${i.str}@${i.x.toFixed(1)},${i.y.toFixed(1)}`);
  return (await itens(bytes, pagina)).itens.filter(i => !branco[pagina].includes(`${i.str}@${i.x.toFixed(1)},${i.y.toFixed(1)}`));
}
const gerar = (sobrescrever, nome = 'Maria Silva') => gerarFichaPdf(exameDeTeste(sobrescrever), { nome, modelo });
const dentro = (i, c) => i.x >= c.x1 && i.x + i.larg <= c.x2 + 0.01 && i.y >= c.y1 && i.y < c.y2;
const naCelula = (lista, c) => lista.filter(i => dentro(i, c)).map(i => i.str).join(' ');

test('3 páginas e nome do arquivo sem o nome do paciente', async () => {
  assert.equal((await itens(await gerar(), 1)).n, 3);
  assert.equal(nomeArquivoFicha(exameDeTeste()), '2026-11-28_ABCD-2345_EXAME2345ABC.pdf');
  assert.equal(modeloDaOnda(2026), 'ficha/ficha-2026.pdf');
  assert.equal(modeloDaOnda(2031), 'ficha/ficha-2026.pdf');
});

test('subgengival: PS, SS e NIC caem na casa certa; não medido fica vazio', async () => {
  const t = await textos(await gerar({ sub: { ps: { '16_V_D': 12, '37_L_D': 5, '17_P_M': 3 }, nic: { '16_V_D': 4, '37_L_D': 0 }, ss: { '16_V_D': 1 } } }), 2);
  assert.equal(naCelula(t, celula(2, '16_V_D', 'PS')), '12');
  assert.equal(naCelula(t, celula(2, '16_V_D', 'NIC')), '4');
  assert.equal(naCelula(t, celula(2, '16_V_D', 'SS')), '1');
  assert.equal(naCelula(t, celula(2, '37_L_D', 'PS')), '5');
  assert.equal(naCelula(t, celula(2, '37_L_D', 'NIC')), '0');
  assert.equal(naCelula(t, celula(2, '17_P_M', 'PS')), '3');
  assert.equal(naCelula(t, celula(2, '16_V_M', 'PS')), '');
  assert.equal(naCelula(t, celula(2, '16_V_M', 'SS')), '0');
});

test('supragengival: 1 no marcado e 0 no examinável não marcado', async () => {
  const t = await textos(await gerar({ supra: { ipv: { '37_L_D': 1 }, isg: {}, frp: { '21_P_M': 1 } } }), 1);
  assert.equal(naCelula(t, celula(1, '37_L_D', 'IPV')), '1');
  assert.equal(naCelula(t, celula(1, '37_L_D', 'ISG')), '0');
  assert.equal(naCelula(t, celula(1, '21_P_M', 'FRP')), '1');
  const valores = t.filter(i => /^[01]$/.test(i.str));
  assert.equal(valores.filter(i => i.y < 381).length, 28 * 6 * 3);
});

test('ausente e não examinável não têm valores; decíduo leva o número dele junto ao impresso', async () => {
  const t = await textos(await gerar({ dentes: { ...dentesPadrao(), 17: 'a', 14: 'd', 15: 'x' } }), 1);
  for (const s of ['17_V_D', '17_P_M', '15_V_V', '15_P_D']) for (const l of ['IPV', 'ISG', 'FRP']) assert.equal(naCelula(t, celula(1, s, l)), '', s + l);
  const d = t.filter(i => i.str === '54');
  assert.equal(d.length, 1);
  assert.ok(d[0].x > 226 && d[0].x + d[0].larg < 274.8 && d[0].y > 380 && d[0].y < 398);
});

// Traços desenhados na página: [todos, tracejados] a mais que na ficha com todos os dentes presentes.
async function tracos(bytes, pagina) {
  const contar = async b => {
    const tarefa = getDocument({ data: new Uint8Array(b), verbosity: 0 });
    const ops = await (await (await tarefa.promise).getPage(pagina)).getOperatorList();
    let caminhos = 0, tracejados = 0;
    ops.fnArray.forEach((f, k) => {
      if (f === OPS.constructPath) caminhos++;
      if (f === OPS.setDash && ops.argsArray[k][0].length) tracejados++;
    });
    await tarefa.destroy();
    return [caminhos, tracejados];
  };
  const [a, b] = [await contar(bytes), await contar(await gerar())];
  return [a[0] - b[0], a[1] - b[1]];
}
test('ausente leva traço contínuo, não examinável tracejado; na página 3, X na caixa', async () => {
  const com = async dentes => gerar({ dentes: { ...dentesPadrao(), ...dentes } });
  const a = await com({ 17: 'a' });
  assert.deepEqual(await tracos(a, 1), [6, 0]); // 3 linhas × 2 faces
  assert.deepEqual(await tracos(a, 2), [6, 0]);
  assert.deepEqual(await tracos(a, 3), [2, 0]);
  const x = await com({ 17: 'x' });
  assert.deepEqual(await tracos(x, 1), [6, 6]);
  assert.deepEqual(await tracos(x, 3), [2, 2]);
});

test('seção não realizada: página sem números e com o motivo', async () => {
  const t = await textos(await gerar({ naoRealizadas: { sub: 'recusou' }, sub: { ps: { '16_V_D': 3 }, nic: {}, ss: {} } }), 2);
  assert.ok(t.some(i => i.str === 'Não realizado: recusou'));
  assert.equal(t.filter(i => /^\d+$/.test(i.str)).length, 0);
});

test('ICDAS: código dentro da face certa', async () => {
  const t = await textos(await gerar({ icdas: { 16: { O: { s: '2', a: 'a', r: '' }, D: { s: '5', a: 'i', r: 'RC' } }, 37: { L: { s: '0', a: '', r: '' } } } }), 3);
  const c16 = caixaDente(16);
  const o = t.find(i => i.str === '2a');
  const d = t.find(i => i.str === 'RC/5i');
  assert.ok(o.x > c16.x1 && o.x < c16.x2 && o.y > c16.y1 && o.y < c16.y2);
  assert.ok(d.x > c16.x1 && d.x < c16.x1 + (c16.x2 - c16.x1) * 0.3, 'distal do 16 fica à esquerda');
  const z = t.find(i => i.str === '0');
  const c37 = caixaDente(37);
  assert.ok(z.x > c37.x1 && z.x < c37.x2 && z.y > c37.y1 + (c37.y2 - c37.y1) * 0.6, 'lingual inferior fica em cima');
});

test('cabeçalho: data, pessoas, medidas e X do aparelho', async () => {
  const pegar = async orto => textos(await gerar({ aparelhoOrto: orto, peso: 45.5, altura: 160 }), 1);
  const t = await pegar(0);
  const cab = t.filter(i => i.y > 440);
  const tem = s => cab.some(i => i.str === s);
  assert.ok(tem('Maria Silva')); assert.ok(tem('Examinador Um')); assert.ok(tem('Anotador Um'));
  assert.ok(tem('45,5 kg')); assert.ok(tem('160 cm'));
  const data = cab.filter(i => i.x > 466 && i.x < 560 && i.y > 468).sort((a, b) => a.x - b.x).map(i => i.str);
  assert.equal(data.join(' '), '28/11/2026');
  const x = cab.filter(i => i.str === 'X');
  assert.equal(x.length, 1); assert.ok(x[0].x > 501 && x[0].x < 510);
  const sim = (await pegar(1)).filter(i => i.str === 'X');
  assert.ok(sim.length === 1 && sim[0].x > 546 && sim[0].x < 555);
  assert.equal((await pegar('')).filter(i => i.str === 'X').length, 0);
});

test('nome longo com caractere fora da fonte: não falha, cabe na linha e usa ?', async () => {
  const t = await textos(await gerar({}, 'Ção '.repeat(40) + '😀 ł'), 1);
  const nome = t.find(i => i.str.startsWith('Ção'));
  assert.ok(nome.x + nome.larg <= 391);
  const curto = await textos(await gerar({}, 'Zé 😀 ł'), 1);
  assert.ok(curto.some(i => i.str === 'Zé ? ?'), JSON.stringify(curto.map(i => i.str).slice(0, 4)));
});

test('rodapé com os códigos e mesmo exame, mesmo conteúdo', async () => {
  const a = await gerar();
  const b = await gerar();
  for (const p of [1, 2, 3]) assert.deepEqual(await textos(a, p), await textos(b, p));
  assert.ok((await textos(a, 1)).some(i => i.str.includes('ABCD-2345') && i.str.includes('EXAME2345ABC')));
});

test('exame incompleto (campos ausentes) ainda gera', async () => {
  const bytes = await gerarFichaPdf({ idExame: 'E', codigoPaciente: 'C', dataExame: '', dentes: dentesPadrao() }, { nome: '', modelo });
  assert.equal((await itens(bytes, 1)).n, 3);
});

test('sítio sem dado fica vazio no PDF, não zero', async () => {
  const bytes = await gerar({ semDado: { ipv: { '16_V_D': 1 }, isg: {}, frp: {}, ss: { '16_V_V': 1 } } });
  assert.equal(naCelula(await textos(bytes, 1), celula(1, '16_V_D', 'IPV')), '');
  assert.equal(naCelula(await textos(bytes, 1), celula(1, '16_V_D', 'ISG')), '0');
  assert.equal(naCelula(await textos(bytes, 2), celula(2, '16_V_V', 'SS')), '');
});

test('motivo longo de não realizado aparece inteiro, sem cortar', async () => {
  const motivo = 'adolescente precisou sair antes do fim porque o responsável chegou e a escola encerrou as atividades mais cedo por causa do temporal que atingiu toda a região central';
  const t = await textos(await gerar({ naoRealizadas: { sub: motivo } }), 2);
  const inteiro = t.filter(i => i.y > 200 && i.y < 460).sort((a, b) => b.y - a.y).map(i => i.str).join(' ');
  assert.equal(inteiro, 'Não realizado: ' + motivo);
});

test('sem data válida, o nome do arquivo continua legível', () => {
  assert.equal(nomeArquivoFicha(exameDeTeste({ dataExame: '' })), 'sem-data_ABCD-2345_EXAME2345ABC.pdf');
});

test('decíduo: o número dele também vai nas páginas 2 e 3, junto à coluna e à caixa do dente', async () => {
  const bytes = await gerar({ dentes: { ...dentesPadrao(), 14: 'd', 35: 'd' } });
  assert.deepEqual((await textos(bytes, 2)).filter(i => /^(54|75)$/.test(i.str)).map(i => i.str).sort(), ['54', '75']);
  const p3 = (await textos(bytes, 3)).filter(i => /^(54|75)$/.test(i.str));
  const sup = p3.find(i => i.str === '54');
  const inf = p3.find(i => i.str === '75');
  const c14 = caixaDente(14);
  const c35 = caixaDente(35);
  assert.ok(sup.x > c14.x1 && sup.x < c14.x2 && sup.y > c14.y2, 'superior: acima da caixa');
  assert.ok(inf.x > c35.x1 && inf.x < c35.x2 && inf.y < c35.y1, 'inferior: abaixo da caixa');
});
