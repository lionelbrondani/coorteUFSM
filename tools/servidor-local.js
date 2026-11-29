// Servidor de desenvolvimento: serve app/ e encaminha POST /api para o doPost do servidor real,
// sobre um banco falso persistido em test-results/banco-local.json.
import http from 'node:http';
import { readFile } from "node:fs/promises";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { carregarServidor } from './carregar-servidor.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pastaApp = path.join(raiz, 'app');
// BANCO=<arquivo> troca o arquivo do banco falso (o teste ponta a ponta usa um próprio).
const arquivoBanco = process.env.BANCO ? path.resolve(process.env.BANCO) : path.join(raiz, 'test-results', 'banco-local.json');
const porta = Number(process.env.PORT) || 8080;

const armazenamento = {
  carregar: () => (existsSync(arquivoBanco) ? JSON.parse(readFileSync(arquivoBanco, 'utf8')) : null),
  salvar: banco => {
    mkdirSync(path.dirname(arquivoBanco), { recursive: true });
    writeFileSync(arquivoBanco, JSON.stringify(banco));
  },
};

const { ctx } = carregarServidor({ armazenamento });

const posicao = process.argv.indexOf('--primeiro-professor');
if (posicao !== -1) {
  const [email, ...nome] = process.argv.slice(posicao + 1);
  if (!email || !nome.length) { console.error('Uso: node tools/servidor-local.js --primeiro-professor <email> <nome>'); process.exit(1); }
  try {
    console.log('Código de acesso:', ctx.criarPrimeiroProfessor(email, nome.join(' ')));
  } catch (e) {
    console.error('Erro:', e.message);
    process.exit(1);
  }
  process.exit(0);
}

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.md': 'text/markdown; charset=utf-8', '.ico': 'image/x-icon',
};

function lerCorpo(req) {
  return new Promise(resolve => {
    const partes = [];
    req.on('data', p => partes.push(p));
    req.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
  });
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api') {
    const saida = req.method === 'POST'
      ? ctx.doPost({ postData: { contents: await lerCorpo(req) } })
      : ctx.doGet();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(saida.getContent());
    return;
  }
  let relativo = decodeURIComponent(url.pathname);
  if (relativo.endsWith('/')) relativo += 'index.html';
  const arquivo = path.join(pastaApp, relativo);
  if (!arquivo.startsWith(pastaApp)) { res.writeHead(403).end(); return; }
  try {
    const conteudo = await readFile(arquivo);
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arquivo)] || 'application/octet-stream' });
    res.end(conteudo);
  } catch {
    res.writeHead(404).end('Não encontrado');
  }
});

servidor.listen(porta, () => console.log(`Coorte local em http://localhost:${porta}`));
