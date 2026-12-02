// Lista dos exames do aluno: enviados (última sincronização) + os que ainda esperam na fila do aparelho.
import { itensDaFila, dadosSincronizados } from './fila.js';

// Um exame que está na fila e também em meusExames aparece uma vez, como 'enviado'.
export async function listaMeusExames(email) {
  const [dados, fila] = await Promise.all([dadosSincronizados(email), itensDaFila(email)]);
  const pacientes = (dados && dados.pacientes) || [];
  const nomeDe = (codigo, pacienteNovo) => {
    const p = pacientes.find(x => x.codigo === codigo);
    return (p && p.nome) || (pacienteNovo && pacienteNovo.nome) || '';
  };
  const itens = new Map();
  for (const e of (dados && dados.meusExames) || []) {
    itens.set(e.idExame, {
      idExame: e.idExame, codigoPaciente: e.codigoPaciente, nomePaciente: nomeDe(e.codigoPaciente),
      dataExame: e.dataExame || '', situacao: 'enviado', ordem: e.recebidoEm || '',
      pdfPendente: e.temPdf === false,
      resumo: { IPV_pct: e.IPV_pct, ISG_pct: e.ISG_pct, PS_media: e.PS_media, ICDAS_lesoes: e.ICDAS_lesoes },
    });
  }
  for (const it of fila) {
    const e = it.envio || {};
    if (itens.has(e.idExame)) continue;
    const item = {
      idExame: e.idExame, idEnvio: it.idEnvio, codigoPaciente: e.codigoPaciente,
      nomePaciente: nomeDe(e.codigoPaciente, e.pacienteNovo),
      dataExame: e.dataExame || '', situacao: it.erro ? 'erro' : 'aguardando', ordem: it.criadoEm || '',
    };
    if (it.erro) item.erro = it.erro;
    itens.set(e.idExame, item);
  }
  return [...itens.values()]
    .sort((a, b) => (a.dataExame === b.dataExame ? (a.ordem < b.ordem ? 1 : a.ordem > b.ordem ? -1 : 0) : a.dataExame < b.dataExame ? 1 : -1))
    .map(({ ordem, ...resto }) => resto);
}

// N = todos os exames da lista; M = os cuja data começa com o ano da onda.
export async function contarMeusExames(email) {
  const [lista, dados] = await Promise.all([listaMeusExames(email), dadosSincronizados(email)]);
  const onda = dados && dados.onda ? String(dados.onda) : '';
  return { total: lista.length, naOnda: onda ? lista.filter(e => e.dataExame.startsWith(onda)).length : 0, onda };
}
