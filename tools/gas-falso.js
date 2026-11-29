// Imitação mínima dos serviços do Google Apps Script usados pelo servidor
// (SpreadsheetApp, PropertiesService, LockService, Utilities, MailApp, ContentService, DriveApp).
// Adaptado da Ficha PED. Usada só nos testes e no servidor local; não vai para o Apps Script.
import { createHash, randomUUID } from 'node:crypto';

export function criarGasFalso(opcoes = {}) {
  // armazenamento: { carregar(): objeto|null, salvar(objeto) } — memória por padrão
  const armazenamento = opcoes.armazenamento || { carregar: () => null, salvar: () => {} };
  const novoBanco = () => ({ planilhas: {}, propriedades: {}, proximoId: 1 });
  let banco = armazenamento.carregar() || novoBanco();
  const salvar = () => armazenamento.salvar(banco);
  const emails = [];
  const leituras = []; // cada getValues: { aba, linha, coluna, nLinhas, nColunas }

  function Range(dadosAba, grade, linha, coluna, nLinhas, nColunas, nomeAba) {
    if (linha < 1 || coluna < 1 || linha - 1 + nLinhas > grade.linhas || coluna - 1 + nColunas > grade.colunas) {
      throw new Error('The coordinates or dimensions of the range are outside the dimensions of the sheet.');
    }
    const garantir = () => {
      while (dadosAba.length < linha - 1 + nLinhas) dadosAba.push([]);
    };
    return {
      getValues() {
        leituras.push({ aba: nomeAba, linha, coluna, nLinhas, nColunas });
        const r = [];
        for (let i = 0; i < nLinhas; i++) {
          const l = dadosAba[linha - 1 + i] || [];
          const v = [];
          for (let j = 0; j < nColunas; j++) {
            const x = l[coluna - 1 + j];
            // Como o Sheets real: o apóstrofo inicial é só marcador de texto e não volta na leitura.
            v.push(x == null ? '' : typeof x === 'string' && x.charAt(0) === "'" ? x.slice(1) : x);
          }
          r.push(v);
        }
        return r;
      },
      setValues(valores) {
        if (valores.length !== nLinhas || valores.some(l => l.length !== nColunas)) {
          throw new Error('setValues: tamanho não confere com o intervalo');
        }
        garantir();
        valores.forEach((l, i) => {
          const alvo = dadosAba[linha - 1 + i];
          l.forEach((v, j) => { alvo[coluna - 1 + j] = v; });
        });
        salvar();
        return this;
      },
      getLastColumn: () => coluna - 1 + nColunas,
      setNumberFormat() { return this; },
      setFontWeight() { return this; },
    };
  }

  function Sheet(ss, nome) {
    const dados = () => ss.abas[nome];
    const grade = () => ss.grade[nome];
    const largura = () => dados().reduce((m, l) => Math.max(m, l.length), 0);
    return {
      getName: () => nome,
      setName(novo) {
        ss.abas[novo] = ss.abas[nome];
        ss.grade[novo] = ss.grade[nome];
        delete ss.abas[nome];
        delete ss.grade[nome];
        ss.ordem[ss.ordem.indexOf(nome)] = novo;
        nome = novo;
        salvar();
        return this;
      },
      getLastRow: () => dados().length,
      getLastColumn: () => largura(),
      getMaxRows: () => grade().linhas,
      getMaxColumns: () => grade().colunas,
      getRange: (l, c, nl, nc) => Range(dados(), grade(), l, c, nl || 1, nc || 1, nome),
      appendRow(valores) {
        // Como no Sheets real: vai para depois da última linha com conteúdo e a grade cresce sozinha.
        if (valores.length > grade().colunas) throw new Error('appendRow: mais colunas que a grade.');
        dados().push(valores.slice());
        if (dados().length > grade().linhas) grade().linhas = dados().length;
        salvar();
        return this;
      },
      getDataRange() {
        const n = dados().length;
        return Range(dados(), grade(), 1, 1, Math.max(n, 1), Math.max(largura(), 1), nome);
      },
      insertRowsAfter(posicao, quantidade) {
        if (dados().length > posicao) dados().splice(posicao, 0, ...Array.from({ length: quantidade }, () => []));
        grade().linhas += quantidade;
        salvar();
        return this;
      },
      insertColumnsAfter(posicao, quantidade) {
        grade().colunas += quantidade;
        dados().forEach(l => { if (l.length > posicao) l.splice(posicao, 0, ...Array(quantidade).fill('')); });
        salvar();
        return this;
      },
      deleteRow(l) { dados().splice(l - 1, 1); salvar(); },
      clear() { dados().length = 0; salvar(); return this; },
      setFrozenRows() { return this; },
    };
  }

  function Spreadsheet(id) {
    const ss = banco.planilhas[id];
    return {
      getId: () => id,
      getName: () => ss.nome,
      getUrl: () => 'https://docs.google.com/spreadsheets/d/' + id,
      getSheets: () => ss.ordem.map(n => Sheet(ss, n)),
      getSheetByName: n => (ss.abas[n] ? Sheet(ss, n) : null),
      insertSheet(n) {
        ss.abas[n] = [];
        ss.grade[n] = { linhas: 1000, colunas: 26 };
        ss.ordem.push(n);
        salvar();
        return Sheet(ss, n);
      },
    };
  }

  const SpreadsheetApp = {
    flush() {},
    create(nome) {
      const id = 'planilha-falsa-' + banco.proximoId++;
      banco.planilhas[id] = { nome, abas: { 'Página1': [] }, grade: { 'Página1': { linhas: 1000, colunas: 26 } }, ordem: ['Página1'] };
      salvar();
      return Spreadsheet(id);
    },
    openById(id) {
      if (!banco.planilhas[id]) throw new Error('Planilha não encontrada: ' + id);
      return Spreadsheet(id);
    },
  };

  const PropertiesService = {
    getScriptProperties: () => ({
      getProperty: k => (k in banco.propriedades ? banco.propriedades[k] : null),
      setProperty(k, v) { banco.propriedades[k] = String(v); salvar(); return this; },
      setProperties(o) { Object.keys(o).forEach(k => { banco.propriedades[k] = String(o[k]); }); salvar(); return this; },
    }),
  };

  const LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };

  // Como no Apps Script, os bytes do resumo são inteiros com sinal (-128..127).
  const paraBytes = v => (typeof v === 'string' ? Buffer.from(v, 'utf8') : Buffer.from(Uint8Array.from(v)));
  const Utilities = {
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    computeDigest(algoritmo, valor) {
      if (algoritmo !== 'SHA_256') throw new Error('Algoritmo não suportado: ' + algoritmo);
      return Array.from(new Int8Array(createHash('sha256').update(paraBytes(valor)).digest()));
    },
    getUuid: () => randomUUID(),
    base64Decode: texto => Array.from(new Int8Array(Buffer.from(texto, 'base64'))),
    newBlob: (bytes, tipo, nome) => ({ bytes: Array.from(bytes), tipo, nome, getName: () => nome }),
    base64Encode: valor => paraBytes(valor).toString('base64'),
  };

  const MailApp = {
    sendEmail(a, assunto, corpo) {
      emails.push(typeof a === 'object' ? { ...a } : { to: a, subject: assunto, body: corpo });
    },
  };

  // Drive: { pastas: { id: { nome, pai } }, arquivos: { id: { nome, pasta, base64 } } }, no mesmo banco persistido.
  const drive = () => {
    if (!banco.drive) banco.drive = { pastas: {}, arquivos: {} };
    return banco.drive;
  };
  const iterador = lista => { let i = 0; return { hasNext: () => i < lista.length, next: () => lista[i++] }; };
  function Arquivo(id) {
    return { getId: () => id, getName: () => drive().arquivos[id].nome, getUrl: () => 'https://drive.google.com/file/d/' + id + '/view', isTrashed: () => !!drive().arquivos[id].lixeira, setTrashed(v) { drive().arquivos[id].lixeira = v; salvar(); return this; } };
  }
  function novaPasta(nome, pai) {
    const id = 'pasta-falsa-' + banco.proximoId++;
    drive().pastas[id] = { nome, pai };
    salvar();
    return Pasta(id);
  }
  function Pasta(id) {
    return {
      getId: () => id,
      getName: () => drive().pastas[id].nome,
      getUrl: () => 'https://drive.google.com/drive/folders/' + id,
      isTrashed: () => !!drive().pastas[id].lixeira,
      setTrashed(v) { drive().pastas[id].lixeira = v; salvar(); return this; },
      createFolder: nome => novaPasta(nome, id),
      getFoldersByName: nome => iterador(Object.entries(drive().pastas).filter(([, p]) => p.pai === id && p.nome === nome).map(([k]) => Pasta(k))),
      getFilesByName: nome => iterador(Object.entries(drive().arquivos).filter(([, a]) => a.pasta === id && a.nome === nome).map(([k]) => Arquivo(k))),
      createFile(blob) {
        const novo = 'arquivo-falso-' + banco.proximoId++;
        drive().arquivos[novo] = { nome: blob.getName(), pasta: id, base64: Buffer.from(Int8Array.from(blob.bytes)).toString('base64') };
        salvar();
        return Arquivo(novo);
      },
    };
  }
  const DriveApp = {
    createFolder: nome => novaPasta(nome, ''),
    getFolderById(id) {
      if (!drive().pastas[id]) throw new Error('No item with the given ID could be found.');
      return Pasta(id);
    },
  };
  const pastaNaLixeira = id => { const p = drive().pastas[id]; return !!p.lixeira || (p.pai ? pastaNaLixeira(p.pai) : false); };
  const caminhoDaPasta = id => {
    const p = drive().pastas[id];
    return (p.pai ? caminhoDaPasta(p.pai) + '/' : '') + p.nome;
  };

  const ContentService = {
    MimeType: { JSON: 'JSON', TEXT: 'TEXT' },
    createTextOutput(texto) {
      let tipo = 'TEXT';
      return {
        setMimeType(t) { tipo = t; return this; },
        getMimeType: () => tipo,
        getContent: () => String(texto),
      };
    },
  };

  const gas = {
    globais: { SpreadsheetApp, PropertiesService, LockService, Utilities, MailApp, ContentService, DriveApp, Logger: { log() {} } },
    emails,
    leituras,
    banco: () => banco,
    zerar() { banco = novoBanco(); salvar(); },
    // Só o que está fora da lixeira (arquivo e pastas acima dele).
    arquivos: () => Object.values(drive().arquivos).filter(a => !a.lixeira && !pastaNaLixeira(a.pasta)).map(a => ({ pasta: caminhoDaPasta(a.pasta), nome: a.nome, bytes: Buffer.from(a.base64, 'base64') })),
    planilhas: () => Object.entries(banco.planilhas).map(([id, p]) => ({ id, nome: p.nome, abas: [...p.ordem] })),
    // planilha: id ou parte do nome ("Sistema", "Coletas"); devolve as linhas como objetos de texto
    lerAba(planilha, aba) {
      const alvo = Object.entries(banco.planilhas).find(([id, p]) =>
        id === planilha || p.nome.toLowerCase().includes(String(planilha).toLowerCase()));
      if (!alvo) throw new Error('Planilha não encontrada: ' + planilha);
      const linhas = alvo[1].abas[aba];
      if (!linhas) throw new Error('Aba não encontrada: ' + aba);
      const [cab = [], ...resto] = linhas;
      return resto
        .filter(l => l.some(v => v !== '' && v != null))
        .map(l => Object.fromEntries(cab.map((c, j) => [c, l[j] == null ? '' : l[j]])));
    },
  };
  return gas;
}
