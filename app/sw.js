// Service worker: pré-armazena todo o app para abrir sem internet. A lista ARQUIVOS é conferida por testes/sw.test.js.
const VERSAO = '1.3.0';
const CACHE = `coorte-${VERSAO}`;
const ARQUIVOS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'icones/icone-192.png',
  'icones/icone-512.png',
  'icones/logo-coorte-branca.png',
  'icones/sorriso.svg',
  'icones/logo-ufsm.png',
  'ficha/ficha-2026.pdf',
  'fontes/OFL.txt',
  'fontes/bebas-neue-400.woff2',
  'fontes/poppins-400.woff2',
  'fontes/poppins-500.woff2',
  'fontes/poppins-600.woff2',
  'fontes/poppins-700.woff2',
  'lib/pdf-lib.LICENSE.md',
  'lib/pdf-lib.esm.min.js',
  'js/api.js',
  'js/app.js',
  'js/auth.js',
  'js/backup.js',
  'js/config.js',
  'js/db.js',
  'js/dentes.js',
  'js/esquema.js',
  'js/exame.js',
  'js/exames-locais.js',
  'js/odontograma.js',
  'js/ficha-medidas.js',
  'js/ficha-pdf.js',
  'js/fichas.js',
  'js/fila.js',
  'js/gps.js',
  'js/icones.js',
  'js/meus-exames.js',
  'js/offline.js',
  'js/periograma.js',
  'js/quadrantes.js',
  'js/resumos.js',
  'js/roteamento.js',
  'js/supra.js',
  'js/tabulacao.js',
  'js/telas/escolher-paciente.js',
  'js/telas/exame-dentes.js',
  'js/telas/exame-icdas.js',
  'js/telas/exame-identificacao.js',
  'js/telas/exame-sub.js',
  'js/telas/exame-supra.js',
  'js/telas/exame-revisar.js',
  'js/telas/exame.js',
  'js/telas/ficha-html.js',
  'js/telas/ficha.js',
  'js/telas/inicio.js',
  'js/telas/login.js',
  'js/telas/meus-exames.js',
  'js/telas/professor-exames.js',
  'js/telas/professor.js',
  'js/telas/professor-backup.js',
  'js/telas/professor-comum.js',
  'js/telas/professor-pacientes.js',
  'js/telas/professor-usuarios.js',
  'js/util.js',
  'js/voltar.js',
];

self.addEventListener('install', evento => {
  evento.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' evita copiar versões velhas do cache HTTP do navegador. Qualquer falha cancela a instalação.
    await Promise.all(ARQUIVOS.map(async a => {
      const res = await fetch(new Request(a, { cache: 'reload' }));
      if (!res.ok) throw new Error(`Falha ao guardar ${a}`);
      await cache.put(a, res);
    }));
    // Só avisa a página se já havia versão anterior controlando-a; a troca espera o pedido da página.
    const clientes = await self.clients.matchAll({ type: 'window' });
    clientes.forEach(c => c.postMessage({ tipo: 'nova-versao' }));
  })());
});

self.addEventListener('activate', evento => {
  evento.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes.filter(n => n.startsWith('coorte-') && n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', evento => {
  if (evento.data && evento.data.tipo === 'pular-espera') self.skipWaiting();
});

self.addEventListener('fetch', evento => {
  const req = evento.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // POST da API e outras origens vão direto à rede
  evento.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardado = await cache.match(req, { ignoreSearch: true });
    if (guardado) return guardado;
    try {
      return await fetch(req);
    } catch (erro) {
      if (req.mode === 'navigate') {
        const inicio = await cache.match('index.html');
        if (inicio) return inicio;
      }
      throw erro;
    }
  })());
});
