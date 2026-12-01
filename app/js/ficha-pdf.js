// Escreve o exame por cima do PDF original da ficha. Sem DOM: roda no navegador e nos testes.
import { DENTES, FACES_ICDAS, ehSuperior, examinavel, sitiosDoDente } from './esquema.js';
import { numeroDeciduo } from './dentes.js';
import { geometria, valorIcdas, codigoIcdas } from './odontograma.js';
import { CABECALHO, celula, faixasDoDente, caixaNumero, caixaTabela, caixaDente } from './ficha-medidas.js';

// Numa onda nova, acrescente o PDF novo aqui. Sem modelo próprio, vale o mais recente.
const MODELOS = { 2026: 'ficha/ficha-2026.pdf' };

export function modeloDaOnda(onda) {
  return MODELOS[onda] || MODELOS[Math.max(...Object.keys(MODELOS).map(Number))];
}

export function nomeArquivoFicha(exame) {
  return `${exame.dataExame || 'sem-data'}_${exame.codigoPaciente}_${exame.idExame}.pdf`;
}

const espessuraCentral = g => g.O.pts[2][1] - g.O.pts[0][1];
const vazio = v => v === undefined || v === null || v === '';
const numeroPt = v => String(v).replace('.', ',');

export async function gerarFichaPdf(exame, { nome, modelo }) {
  const { PDFDocument, StandardFonts, rgb, degrees } = await import('../lib/pdf-lib.esm.min.js');
  const pdf = await PDFDocument.load(modelo, { updateMetadata: false });
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const tinta = rgb(0.04, 0.14, 0.42);
  const fraca = rgb(0.45, 0.5, 0.6);
  const paginas = pdf.getPages();
  const suportados = new Set(normal.getCharacterSet());
  const limpar = t => Array.from(String(vazio(t) ? '' : t).normalize('NFC').replace(/\s+/g, ' ').trim(),
    c => (suportados.has(c.codePointAt(0)) ? c : '?')).join('');

  const nao = exame.naoRealizadas || {};
  const dentes = exame.dentes || {};
  const ok = d => examinavel(dentes[d]);

  // Texto que começa em x e nunca passa de `ate`: diminui até 5 pt e depois corta com reticências.
  function linhaDeTexto(pagina, texto, { x, y, ate }) {
    let t = limpar(texto);
    if (!t) return;
    let tam = 11;
    while (tam > 5 && normal.widthOfTextAtSize(t, tam) > ate - x) tam -= 0.5;
    while (t.length > 1 && normal.widthOfTextAtSize(t, tam) > ate - x) t = t.slice(0, -2) + '…';
    paginas[pagina - 1].drawText(t, { x, y, size: tam, font: normal, color: tinta });
  }

  function noCentro(pagina, texto, c, { tam = 9, fonte = normal, cor = tinta } = {}) {
    const larg = fonte.widthOfTextAtSize(texto, tam);
    paginas[pagina - 1].drawText(texto, {
      x: (c.x1 + c.x2 - larg) / 2, y: (c.y1 + c.y2) / 2 - tam * 0.36, size: tam, font: fonte, color: cor,
    });
  }

  function cabecalho() {
    linhaDeTexto(1, nome, CABECALHO.nome);
    linhaDeTexto(1, exame.examinador, CABECALHO.examinador);
    linhaDeTexto(1, exame.anotador, CABECALHO.anotador);
    if (!vazio(exame.peso)) linhaDeTexto(1, numeroPt(exame.peso) + ' kg', CABECALHO.peso);
    if (!vazio(exame.altura)) linhaDeTexto(1, numeroPt(exame.altura) + ' cm', CABECALHO.altura);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(exame.dataExame || '');
    if (m) {
      // As barras impressas são apertadas demais: cobre e escreve a data inteira.
      const { x, y, barras } = CABECALHO.data;
      paginas[0].drawRectangle({ ...barras, color: rgb(1, 1, 1) });
      paginas[0].drawText(`${m[3]}/${m[2]}/${m[1]}`, { x, y, size: 11, font: normal, color: tinta });
    }
    const orto = { 0: CABECALHO.orto.nao, 1: CABECALHO.orto.sim }[exame.aparelhoOrto];
    if (orto) paginas[0].drawText('X', { x: orto - negrito.widthOfTextAtSize('X', 10) / 2, y: CABECALHO.orto.y, size: 10, font: negrito, color: tinta });
  }

  const semDado = exame.semDado || {};
  // 1, 0 ou vazio (célula sem dado em COLETAS).
  function marca(pagina, chave, linha, marcados) {
    const sim = !!(marcados || {})[chave];
    if (!sim && (semDado[linha.toLowerCase()] || {})[chave]) return;
    noCentro(pagina, sim ? '1' : '0', celula(pagina, chave, linha), sim ? { fonte: negrito } : { cor: fraca });
  }

  function tracoSemExame(pagina, d, pontos) {
    paginas[pagina - 1].drawLine({
      start: pontos[0], end: pontos[1], thickness: 1, color: tinta, ...(dentes[d] === 'x' ? { dashArray: [3, 2] } : {}),
    });
  }

  // Tabelas das páginas 1 e 2: `valor(chave, celulaDe)` escreve os três índices de um sítio.
  function tabela(pagina, secao, escrever) {
    if (nao[secao]) {
      avisoNaoRealizado(pagina, nao[secao], caixaTabela(pagina));
      return;
    }
    DENTES.forEach(d => {
      if (!ok(d)) {
        faixasDoDente(pagina, d).forEach(f => {
          const y = (f.y1 + f.y2) / 2;
          tracoSemExame(pagina, d, [{ x: f.x1 + 2, y }, { x: f.x2 - 2, y }]);
        });
        return;
      }
      if (dentes[d] === 'd') {
        const c = caixaNumero(pagina, d);
        paginas[pagina - 1].drawText(numeroDeciduo(d) || 'd', { x: (c.x1 + c.x2) / 2 + 9, y: c.y1 + 4, size: 9, font: negrito, color: tinta });
      }
      sitiosDoDente(d).forEach(s => escrever(s.chave));
    });
  }

  // Faixa branca com o motivo, por cima da tabela vazia.
  function avisoNaoRealizado(pagina, motivo, c) {
    const LARG = 640;
    const texto = 'Não realizado: ' + limpar(motivo);
    let tam = 14;
    while (tam > 9 && negrito.widthOfTextAtSize(texto, tam) > LARG) tam -= 0.5;
    // Não coube em uma linha: quebra por palavras (e palavras enormes, por letras).
    const linhas = [''];
    const cabe = s => negrito.widthOfTextAtSize(s, tam) <= LARG;
    texto.split(' ').forEach(palavra => {
      const atual = linhas[linhas.length - 1];
      if (cabe(atual ? atual + ' ' + palavra : palavra)) { linhas[linhas.length - 1] = atual ? atual + ' ' + palavra : palavra; return; }
      if (atual) linhas.push('');
      Array.from(palavra).forEach(letra => {
        if (!cabe(linhas[linhas.length - 1] + letra)) linhas.push('');
        linhas[linhas.length - 1] += letra;
      });
    });
    const alturaLinha = tam * 1.3;
    const larg = Math.max(...linhas.map(l => negrito.widthOfTextAtSize(l, tam))) + 24;
    const alt = linhas.length * alturaLinha + 12;
    const meio = (c.y1 + c.y2) / 2;
    paginas[pagina - 1].drawRectangle({
      x: (c.x1 + c.x2 - larg) / 2, y: meio - alt / 2, width: larg, height: alt,
      color: rgb(1, 1, 1), borderColor: tinta, borderWidth: 1,
    });
    linhas.forEach((l, k) => {
      const y = meio + (linhas.length / 2 - k - 0.5) * alturaLinha;
      noCentro(pagina, l, { x1: c.x1, x2: c.x2, y1: y, y2: y }, { tam, fonte: negrito });
    });
  }

  function supra() {
    const v = exame.supra || {};
    tabela(1, 'supra', chave => ['IPV', 'ISG', 'FRP'].forEach(l => marca(1, chave, l, v[l.toLowerCase()])));
  }

  function sub() {
    const v = exame.sub || {};
    tabela(2, 'sub', chave => {
      ['PS', 'NIC'].forEach(l => {
        const n = (v[l.toLowerCase()] || {})[chave];
        if (!vazio(n)) noCentro(2, String(n), celula(2, chave, l), { tam: 10 });
      });
      marca(2, chave, 'SS', v.ss);
    });
  }

  function icdas() {
    if (nao.icdas) {
      avisoNaoRealizado(3, nao.icdas, { x1: 80, x2: 760, y1: 240, y2: 270 });
      return;
    }
    const pagina = paginas[2];
    DENTES.forEach(d => {
      const c = caixaDente(d);
      const L = c.x2 - c.x1;
      const A = c.y2 - c.y1;
      if (!ok(d)) {
        tracoSemExame(3, d, [{ x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }]);
        tracoSemExame(3, d, [{ x: c.x1, y: c.y2 }, { x: c.x2, y: c.y1 }]);
        return;
      }
      if (dentes[d] === 'd' && numeroDeciduo(d)) {
        const y = ehSuperior(d) ? c.y2 + 5 : c.y1 - 11;
        pagina.drawText(numeroDeciduo(d), { x: c.x2 - 11, y, size: 8, font: negrito, color: tinta });
      }
      const g = geometria(d);
      FACES_ICDAS.forEach(f => {
        const codigo = codigoIcdas(valorIcdas(exame, d, f));
        if (!codigo) return;
        const vertical = g[f].eixo === 'v';
        const cabe = (vertical ? g[f].comp * A : g[f].larg * L) * 0.8;
        // Espessura da face no sentido do texto, para não encostar nas linhas do desenho.
        // No desenho impresso, as faces proximais ocupam os 24% de cada lado em todos os dentes.
        const cy0 = g[f].centro[1];
        const cx0 = !vertical ? g[f].centro[0] : g[f].centro[0] < 0.5 ? 0.12 : 0.88;
        const espessura = f === 'O' ? espessuraCentral(g) * A : vertical ? 2 * Math.min(cx0, 1 - cx0) * L : 2 * Math.min(cy0, 1 - cy0) * A;
        let tam = Math.min(8, espessura * 0.62);
        while (tam > 3.5 && negrito.widthOfTextAtSize(codigo, tam) > cabe) tam -= 0.25;
        const larg = negrito.widthOfTextAtSize(codigo, tam);
        const cx = c.x1 + cx0 * L;
        const cy = c.y2 - cy0 * A;
        pagina.drawText(codigo, vertical
          ? { x: cx + tam * 0.36, y: cy - larg / 2, size: tam, font: negrito, color: tinta, rotate: degrees(90) }
          : { x: cx - larg / 2, y: cy - tam * 0.36, size: tam, font: negrito, color: tinta });
      });
    });
  }

  cabecalho();
  supra();
  sub();
  icdas();
  const rodape = limpar(`Paciente ${exame.codigoPaciente || ''} · Exame ${exame.idExame || ''}`);
  paginas.forEach(p => p.drawText(rodape, { x: CABECALHO.rodape.x, y: CABECALHO.rodape.y, size: 7, font: normal, color: fraca }));
  return pdf.save();
}
