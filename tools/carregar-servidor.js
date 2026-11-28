// Carrega o servidor Apps Script de verdade (servidor/*.gs e módulos compartilhados de app/js) num único
// vm.Context, como o Apps Script faz (um só escopo global), com os serviços do Google falsos.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import { criarGasFalso } from './gas-falso.js';
import { MODULOS, NOMES, moduloGerado } from './montar-servidor.js';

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
  const gas = criarGasFalso({ armazenamento });
  let relogio = agora == null ? null : Number(agora);
  const ctx = vm.createContext({ ...gas.globais, __agora: () => (relogio == null ? Date.now() : relogio) });
  vm.runInContext(PREAMBULO_DATA, ctx);

  // Ordem deliberadamente adversa (o Apps Script não garante nenhuma): arquivos do servidor em ordem
  // alfabética inversa e os módulos compartilhados por último, também invertidos. Assim, ler no
  // carregamento um valor de outro arquivo quebra os testes. Os módulos compartilhados são montados
  // em memória: nada é gravado em disco aqui (os testes rodam em processos paralelos).
  const partes = arquivosGs(pastaServidor).reverse()
    .map(f => `// ---- ${path.basename(f)}\n${readFileSync(f, 'utf8')}`);
  [...MODULOS].reverse().forEach(m => partes.push(`// ---- ${NOMES[m]}.gs\n${moduloGerado(m)}`));
  const codigo = partes.join('\n');
  vm.runInContext(codigo, ctx, { filename: 'servidor.gs' });

  const avaliar = texto => vm.runInContext(texto, ctx);
  function chamar(acao, dados, token) {
    const contents = JSON.stringify({ acao, dados, token });
    return JSON.parse(ctx.doPost({ postData: { contents } }).getContent());
  }
  return { ctx, gas, chamar, avaliar, relogio: { definir: d => { relogio = Number(d); } } };
}
