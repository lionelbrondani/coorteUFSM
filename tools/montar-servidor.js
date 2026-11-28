// Copia os módulos compartilhados de app/js para servidor/gerado/*.gs,
// removendo as linhas `import` e o prefixo `export`.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULOS = ['esquema', 'resumos', 'tabulacao'];
const NOMES = { esquema: 'Esquema', resumos: 'Resumos', tabulacao: 'Tabulacao' };

export function montar() {
  const destino = path.join(raiz, 'servidor', 'gerado');
  mkdirSync(destino, { recursive: true });
  for (const m of MODULOS) {
    const fonte = readFileSync(path.join(raiz, 'app', 'js', m + '.js'), 'utf8');
    const saida = fonte
      .split(/\r?\n/)
      .filter(l => !/^import\s.*from\s.*;\s*$/.test(l))
      .map(l => l.replace(/^export\s+/, ''))
      .join('\n');
    const cab = `// GERADO por tools/montar-servidor.js a partir de app/js/${m}.js. Não edite.\n`;
    writeFileSync(path.join(destino, NOMES[m] + '.gs'), cab + saida);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) montar();
