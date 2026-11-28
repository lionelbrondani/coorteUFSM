// Carrega o servidor Apps Script de verdade (servidor/gerado/*.gs e servidor/*.gs) num único
// vm.Context, como o Apps Script faz (um só escopo global), com os serviços do Google falsos.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import { criarGasFalso } from './gas-falso.js';
import { montar } from './montar-servidor.js';

const pastaServidor = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'servidor');

function arquivosGs(pasta) {
  return readdirSync(pasta).filter(n => n.endsWith('.gs')).sort().map(n => path.join(pasta, n));
}

// Date do contexto: sem argumentos e Date.now() devolvem o relógio simulado.
const PREAMBULO_DATA = `(function (Original) {
  class DataSimulada extends Original {
    constructor(...a) { if (a.length === 0) super(__agora()); else super(...a); }
    static now() { return __agora(); }
  }
  globalThis.Date = DataSimulada;
})(Date);`;

/**
 * @param {{ agora?: Date|number, armazenamento?: object }} opcoes
 * `agora` fixa o "agora" visto pelo servidor; `relogio.definir()` o muda depois.
 */
export function carregarServidor({ agora, armazenamento } = {}) {
  montar();
  const gas = criarGasFalso({ armazenamento });
  let relogio = agora == null ? null : Number(agora);
  const ctx = vm.createContext({ ...gas.globais, __agora: () => (relogio == null ? Date.now() : relogio) });
  vm.runInContext(PREAMBULO_DATA, ctx);

  const arquivos = [...arquivosGs(path.join(pastaServidor, 'gerado')), ...arquivosGs(pastaServidor)];
  const codigo = arquivos.map(f => `// ---- ${path.basename(f)}\n${readFileSync(f, 'utf8')}`).join('\n');
  vm.runInContext(codigo, ctx, { filename: 'servidor.gs' });

  const avaliar = texto => vm.runInContext(texto, ctx);
  function chamar(acao, dados, token) {
    const contents = JSON.stringify({ acao, dados, token });
    return JSON.parse(ctx.doPost({ postData: { contents } }).getContent());
  }
  return { ctx, gas, chamar, avaliar, relogio: { definir: d => { relogio = Number(d); } } };
}
