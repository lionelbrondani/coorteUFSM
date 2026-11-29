// Fichas em PDF: envio das que faltam no servidor (nunca segura a fila de exames) e download.
import { obter, gravar } from './db.js';
import { chamar, ErroApi } from './api.js';
import { carregarExame } from './exames-locais.js';
import { gerarFichaPdf, modeloDaOnda, nomeArquivoFicha } from './ficha-pdf.js';

const TEMPO_LIMITE_PDF_MS = 180000; // o PDF é grande para a internet do celular
const norm = email => String(email || '').trim().toLowerCase();

export function base64De(bytes) {
  let texto = '';
  for (let i = 0; i < bytes.length; i += 0x8000) texto += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(texto);
}

export async function gerarFicha(exame, nome) {
  const res = await fetch(new URL('../' + modeloDaOnda(exame.onda), import.meta.url));
  if (!res.ok) throw new Error('Modelo da ficha indisponível.');
  return gerarFichaPdf(exame, { nome, modelo: new Uint8Array(await res.arrayBuffer()) });
}

async function marcarEnviada(email, idExame) {
  const registro = await obter('cache', `${email}:sinc`);
  const item = registro && registro.dados.meusExames.find(e => e.idExame === idExame);
  if (!item) return;
  item.temPdf = true;
  await gravar('cache', registro);
}

const emAndamento = new Map();
const desistidas = new Set(); // falharam por motivo que não passa; novas tentativas só ao reabrir o app

export function enviarFichasPendentes(conta, opcoes = {}) {
  const email = norm(conta.email);
  if (!emAndamento.has(email)) {
    emAndamento.set(email, enviar(email, conta, opcoes).finally(() => emAndamento.delete(email)));
  }
  return emAndamento.get(email);
}

async function enviar(email, contaRecebida, { gerar = gerarFicha, limite = 3 }) {
  const registro = await obter('cache', `${email}:sinc`);
  const conta = (await obter('contas', email)) || contaRecebida;
  const lista = ((registro && registro.dados && registro.dados.meusExames) || [])
    .filter(e => e.temPdf === false && !desistidas.has(e.idExame)); // sem temPdf: servidor antigo
  let enviadas = 0;
  let falhas = 0;
  if (conta.precisaLogin) return { enviadas, falhas };
  for (const { idExame } of lista.slice(0, limite)) {
    try {
      const { exame, nome } = await carregarExame(conta, idExame);
      const pdfBase64 = base64De(await gerar(exame, nome));
      await chamar('salvarFichaPdf', { idExame, pdfBase64 }, conta.token, { tempoLimiteMs: TEMPO_LIMITE_PDF_MS });
      await marcarEnviada(email, idExame);
      enviadas += 1;
    } catch (e) {
      falhas += 1;
      if (e instanceof ErroApi && e.codigo === 'SESSAO') {
        const atual = await obter('contas', email);
        if (atual) await gravar('contas', { ...atual, precisaLogin: true });
        break;
      }
      if (e instanceof ErroApi && e.codigo === 'REDE') break;
      if (e.message === 'SEM_COPIA' || (e instanceof ErroApi && !e.definitivo)) continue;
      desistidas.add(idExame);
      console.error('Ficha em PDF não enviada:', idExame, e);
    }
  }
  return { enviadas, falhas };
}

export async function baixarFicha(exame, nome) {
  const bytes = await gerarFicha(exame, nome);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivoFicha(exame);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
