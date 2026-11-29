// Cliente da API (Apps Script). O servidor sempre responde HTTP 200 com JSON.
import { CONFIG } from './config.js';

const TEMPO_LIMITE_MS = 30000;

export class ErroApi extends Error {
  constructor(codigo, mensagem, definitivo) {
    super(mensagem);
    this.name = 'ErroApi';
    this.codigo = codigo;
    this.mensagem = mensagem;
    this.definitivo = definitivo;
  }
}

const erroRede = () => new ErroApi('REDE', 'Sem resposta válida do servidor.', false);

export async function chamar(acao, dados, token, { tempoLimiteMs = TEMPO_LIMITE_MS } = {}) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), tempoLimiteMs);
  let resposta;
  try {
    const res = await globalThis.fetch(CONFIG.urlApi, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ acao, token, dados }),
      signal: controle.signal,
    });
    if (!res.ok) throw erroRede();
    resposta = JSON.parse(await res.text());
  } catch (e) {
    if (e instanceof ErroApi) throw e;
    throw erroRede();
  } finally {
    clearTimeout(timer);
  }
  if (!resposta || typeof resposta !== 'object') throw erroRede();
  if (resposta.ok === false) throw new ErroApi(resposta.codigo, resposta.mensagem, !!resposta.definitivo);
  if (resposta.ok !== true) throw erroRede();
  return resposta.dados;
}
