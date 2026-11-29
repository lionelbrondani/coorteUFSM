// Fichas em PDF: envio das que faltam no servidor (nunca segura a fila de exames) e download.
import { obter, atualizar, listarPorEmail } from './db.js';
import { chamar, ErroApi } from './api.js';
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

function marcarEnviada(email, idExame) {
  return atualizar('cache', `${email}:sinc`, registro => {
    const item = ((registro.dados && registro.dados.meusExames) || []).find(e => e.idExame === idExame);
    if (!item) return undefined;
    item.temPdf = true;
    return registro;
  });
}

const emAndamento = new Map();
const desistidas = new Set(); // falharam por motivo que não passa; novas tentativas só ao reabrir o app

// Esperas crescentes (por conta e por exame), para uma falha não gastar internet nem bateria a cada ciclo.
const ESPERAS_MIN = [1, 5, 15, 60];
const esperas = new Map(); // chave → { n, ate }
function adiar(chave, agora) {
  const n = ((esperas.get(chave) || {}).n || 0) + 1;
  esperas.set(chave, { n, ate: agora + ESPERAS_MIN[Math.min(n, ESPERAS_MIN.length) - 1] * 60000 });
}
const esperando = (chave, agora) => esperas.has(chave) && agora < esperas.get(chave).ate;
const falhasDe = chave => (esperas.get(chave) || {}).n || 0;

export function esquecerEsperas() {
  esperas.clear();
  desistidas.clear();
}

export function enviarFichasPendentes(conta, opcoes = {}) {
  const email = norm(conta.email);
  if (!emAndamento.has(email)) {
    emAndamento.set(email, enviar(email, conta, opcoes).finally(() => emAndamento.delete(email)));
  }
  return emAndamento.get(email);
}

async function enviar(email, contaRecebida, { gerar = gerarFicha, limite = 3, agora = Date.now() }) {
  let enviadas = 0;
  let falhas = 0;
  const resultado = () => ({ enviadas, falhas });
  if (globalThis.navigator && globalThis.navigator.onLine === false) return resultado();
  if (esperando(email, agora)) return resultado();
  const conta = (await obter('contas', email)) || contaRecebida;
  if (conta.precisaLogin) return resultado();
  if ((await listarPorEmail('fila', email)).some(i => !i.erro)) return resultado(); // primeiro os exames
  const registro = await obter('cache', `${email}:sinc`);
  const lista = ((registro && registro.dados && registro.dados.meusExames) || [])
    .map(e => ({ idExame: e.idExame, temPdf: e.temPdf, chave: `${email}:${e.idExame}` }))
    .filter(e => e.temPdf === false && !desistidas.has(e.chave) && !esperando(e.chave, agora)) // sem temPdf: servidor antigo
    .sort((a, b) => falhasDe(a.chave) - falhasDe(b.chave)); // quem já falhou não segura os outros
  for (const { idExame, chave } of lista.slice(0, limite)) {
    try {
      // Sempre do servidor: a ficha guardada é igual à planilha. Sem rede, para aqui, antes de gerar.
      const { exame, nomePaciente } = await chamar('obterExame', { idExame, motivo: 'ficha' }, conta.token);
      const pdfBase64 = base64De(await gerar(exame, nomePaciente));
      await chamar('salvarFichaPdf', { idExame, pdfBase64 }, conta.token, { tempoLimiteMs: TEMPO_LIMITE_PDF_MS });
      await marcarEnviada(email, idExame);
      esperas.delete(email);
      esperas.delete(chave);
      enviadas += 1;
    } catch (e) {
      falhas += 1;
      if (e instanceof ErroApi && e.codigo === 'SESSAO') {
        // Só se ainda for a mesma sessão: a pessoa pode ter entrado de novo durante o envio.
        await atualizar('contas', email, atual => (atual.token === conta.token ? { ...atual, precisaLogin: true } : undefined));
        break;
      }
      if (e instanceof ErroApi && !e.definitivo) { // REDE ou INTERNO: pode passar
        adiar(email, agora);
        adiar(chave, agora);
        break;
      }
      desistidas.add(chave);
      console.error('Ficha em PDF não enviada:', idExame, e);
    }
  }
  return resultado();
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
