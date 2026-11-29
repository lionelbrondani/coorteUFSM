/* Fichas em PDF: guardadas numa pasta privada do Drive (identificam o paciente) e listadas na aba Fichas. */

const PASTA_FICHAS = 'Coorte · Fichas PDF';
const LIMITE_PDF_BYTES = 5 * 1024 * 1024;

/** Execute uma vez no editor, antes de publicar esta versão: o Google pede a permissão do Drive. */
function autorizarDrive() {
  const url = comTrava_(function () { return pastaFichas_().getUrl(); });
  Logger.log('Drive autorizado. Pasta das fichas: ' + url);
  return url;
}

/** A pasta guardada na propriedade, ou null se não existe mais ou está na lixeira. */
function pastaGuardada_() {
  const id = PropertiesService.getScriptProperties().getProperty('FICHAS_PASTA_ID');
  if (!id) return null;
  try {
    const pasta = DriveApp.getFolderById(id);
    return pasta.isTrashed() ? null : pasta;
  } catch (e) {
    return null; // apagada de vez
  }
}

/** Pasta das fichas, criada quando falta. Chamar dentro de comTrava_. */
function pastaFichas_() {
  const existente = pastaGuardada_();
  if (existente) return existente;
  const pasta = DriveApp.createFolder(PASTA_FICHAS);
  PropertiesService.getScriptProperties().setProperty('FICHAS_PASTA_ID', pasta.getId());
  return pasta;
}

/** Primeiro item fora da lixeira, ou null (o Drive devolve também os da lixeira). */
function foraDaLixeira_(iterador) {
  while (iterador.hasNext()) {
    const item = iterador.next();
    if (!item.isTrashed()) return item;
  }
  return null;
}

/** Subpasta da onda. Procura fora da trava; só cria dentro dela. */
function subpastaDaOnda_(onda) {
  const raiz = pastaGuardada_();
  const achada = raiz && foraDaLixeira_(raiz.getFoldersByName(onda));
  if (achada) return achada;
  return comTrava_(function () {
    const pai = pastaFichas_();
    return foraDaLixeira_(pai.getFoldersByName(onda)) || pai.createFolder(onda);
  });
}

/** Confere tamanho e assinatura sem decodificar o arquivo inteiro; devolve os bytes. */
function bytesDoPdf_(base64) {
  dado_(typeof base64 === 'string' && base64.length > 0, 'PDF ausente.');
  dado_(base64.length <= Math.ceil(LIMITE_PDF_BYTES / 3) * 4, 'PDF grande demais.');
  dado_(base64.indexOf('JVBERi') === 0, 'O arquivo não é um PDF.'); // "%PDF-" em base64
  try {
    return Utilities.base64Decode(base64);
  } catch (e) {
    return erro_('DADOS', 'PDF corrompido.');
  }
}

/** O arquivo com este nome: o de uma tentativa anterior que caiu no meio, ou um novo. */
function criarArquivoFicha_(pasta, nome, bytes) {
  return foraDaLixeira_(pasta.getFilesByName(nome)) || pasta.createFile(Utilities.newBlob(bytes, 'application/pdf', nome));
}

function salvarFichaPdf_(d, usuario) {
  const bytes = bytesDoPdf_(d.pdfBase64);
  const linha = exameVisivel_(d.idExame, usuario);
  if (idsComFicha_()[linha.idExame]) return { repetido: true };
  const nome = (partesData_(linha.dataExame) ? linha.dataExame : 'sem-data') + '_' + linha.codigoPaciente + '_' + linha.idExame + '.pdf';
  const pasta = subpastaDaOnda_(linha.onda || 'sem onda');
  // Criar o arquivo leva segundos: fica fora da trava para não segurar o recebimento de exames.
  const arquivo = criarArquivoFicha_(pasta, nome, bytes);
  return comTrava_(function () {
    const ja = lerTabela_(abaSistema_('Fichas')).filter(function (f) { return f.idExame === linha.idExame; })[0];
    if (ja) {
      if (ja.idArquivo !== arquivo.getId()) arquivo.setTrashed(true);
      return { repetido: true };
    }
    acrescentarObjeto_(abaSistema_('Fichas'), {
      idExame: linha.idExame,
      codigoPaciente: linha.codigoPaciente,
      onda: linha.onda,
      idArquivo: arquivo.getId(),
      link: arquivo.getUrl(),
      idUsuario: usuario.idUsuario,
      recebidoEm: new Date().toISOString(),
    });
    registrar_(usuario.idUsuario, 'salvar ficha', linha.idExame, '');
    return { repetido: false };
  });
}
