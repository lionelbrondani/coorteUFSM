// Copia os módulos compartilhados de app/js para servidor/gerado/*.gs,
// removendo as linhas `import` e o prefixo `export`.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULOS = ['esquema', 'resumos', 'tabulacao'];
const NOMES = { esquema: 'Esquema', resumos: 'Resumos', tabulacao: 'Tabulacao' };

/** Código Apps Script de um módulo compartilhado (sem escrever em disco). */
export function moduloGerado(m) {
  const fonte = readFileSync(path.join(raiz, 'app', 'js', m + '.js'), 'utf8');
  const saida = fonte
    .split(/\r?\n/)
    .filter(l => !/^import\s.*from\s.*;\s*$/.test(l))
    .map(l => l.replace(/^export\s+/, ''))
    .join('\n');
  return `// GERADO por tools/montar-servidor.js a partir de app/js/${m}.js. Não edite.\n` + saida;
}

export { MODULOS, NOMES };

/** Passo de build para o clasp: grava servidor/gerado/*.gs. Os testes não chamam isto. */
export function montar() {
  const destino = path.join(raiz, 'servidor', 'gerado');
  mkdirSync(destino, { recursive: true });
  for (const m of MODULOS) writeFileSync(path.join(destino, NOMES[m] + '.gs'), moduloGerado(m));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) montar();
