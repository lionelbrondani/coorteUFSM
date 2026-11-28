// Leitura da cópia de segurança (arquivo gerado por fila.gerarBackup). Sem DOM.
const MENSAGEM = 'Arquivo não é uma cópia de segurança da coorte.';

export function lerArquivoBackup(texto) {
  let dados;
  try {
    dados = JSON.parse(texto);
  } catch {
    throw new Error(MENSAGEM);
  }
  if (!dados || dados.tipo !== 'coorte-backup' || dados.versao !== 1 || !Array.isArray(dados.fila)) throw new Error(MENSAGEM);
  return dados.fila;
}

// Quantos rascunhos (exames não finalizados) a cópia traz; eles não são importados.
export function rascunhosDoBackup(texto) {
  try {
    const dados = JSON.parse(texto);
    return dados && Array.isArray(dados.rascunhos) ? dados.rascunhos.length : 0;
  } catch {
    return 0;
  }
}

// E-mail de quem gerou a cópia, só para exibir (vazio se ausente).
export function emailDoBackup(texto) {
  try {
    const dados = JSON.parse(texto);
    return dados && typeof dados.email === 'string' ? dados.email : '';
  } catch {
    return '';
  }
}
