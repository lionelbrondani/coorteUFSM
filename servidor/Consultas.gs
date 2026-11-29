/* Consulta de exames já gravados. COLETAS é a fonte: o exame é reconstruído da linha (exameDeLinha). */

const COLUNAS_LISTA_EXAMES = ['idExame', 'atual', 'codigoPaciente', 'aluno', 'onda', 'dataExame', 'recebidoEm', 'IPV_pct', 'ISG_pct', 'PS_media', 'ICDAS_lesoes'];
const CAMPOS_LISTA_EXAMES = ['idExame', 'codigoPaciente', 'onda', 'dataExame', 'recebidoEm', 'IPV_pct', 'ISG_pct', 'PS_media', 'ICDAS_lesoes'];

/** Linha atual do exame em COLETAS, como objeto de texto com `_linha`; null se não houver. */
function linhaDeColetas_(idExame) {
  const alvo = texto_(idExame);
  if (!alvo) return null;
  const sh = abaColetas_();
  const achada = lerColunas_(sh, ['idExame', 'atual']).filter(function (x) { return x.idExame === alvo && x.atual === '1'; })[0];
  if (!achada) return null;
  const cab = cabecalhoDe_(sh);
  const valores = sh.getRange(achada._linha, 1, 1, cab.length).getValues()[0];
  const o = { _linha: achada._linha };
  cab.forEach(function (c, j) { o[c] = texto_(valores[j]); });
  return o;
}

/** { idExame: true } dos exames que já têm ficha em PDF. */
function idsComFicha_() {
  const ids = {};
  lerColunas_(abaSistema_('Fichas'), ['idExame']).forEach(function (f) { ids[f.idExame] = true; });
  return ids;
}

/** Linha do exame, se este usuário pode vê-lo: o professor vê todos; o aluno, só os próprios. */
function exameVisivel_(idExame, usuario) {
  const linha = linhaDeColetas_(idExame);
  if (!linha) erro_('NAO_ENCONTRADO', 'Exame não encontrado.');
  if (usuario.perfil !== 'professor' && linha.aluno !== usuario.idUsuario) erro_('NEGADO', 'Este exame é de outro usuário.');
  return linha;
}

function obterExame_(d, usuario) {
  const linha = exameVisivel_(d.idExame, usuario);
  const paciente = lerTabela_(abaSistema_('Pacientes')).filter(function (p) { return p.codigo === linha.codigoPaciente; })[0];
  // O app busca o exame também para montar o PDF; no Log, isso não é alguém abrindo o exame.
  registrar_(usuario.idUsuario, d.motivo === 'ficha' ? 'gerar ficha' : 'abrir exame', linha.idExame, '');
  return {
    exame: exameDeLinha(linha),
    nomePaciente: paciente ? paciente.nome : '',
    temPdf: idsComFicha_()[linha.idExame] === true,
  };
}

function nomesPor_(aba, chave) {
  const nomes = {};
  lerColunas_(abaSistema_(aba), [chave, 'nome']).forEach(function (x) { nomes[x[chave]] = x.nome; });
  return nomes;
}

function listarExames_(d, usuario) {
  const pacientes = nomesPor_('Pacientes', 'codigo');
  const usuarios = nomesPor_('Usuarios', 'idUsuario');
  const comFicha = idsComFicha_();
  const lista = lerColunas_(abaColetas_(), COLUNAS_LISTA_EXAMES)
    .filter(function (x) { return x.atual === '1'; })
    .map(function (x) {
      const o = recortar_(x, CAMPOS_LISTA_EXAMES);
      o.nomePaciente = pacientes[x.codigoPaciente] || '';
      o.nomeAluno = usuarios[x.aluno] || '';
      o.temPdf = comFicha[x.idExame] === true;
      return o;
    });
  registrar_(usuario.idUsuario, 'listar exames', lista.length, '');
  return lista;
}
