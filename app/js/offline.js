// O app está inteiro no aparelho? O service worker só ativa depois de guardar todos os arquivos da versão.
export async function prontoOffline({ caches, controlador, versao }) {
  try {
    if (!caches || !controlador || controlador.state !== 'activated') return false;
    const nome = `coorte-${versao}`;
    if (!(await caches.has(nome))) return false;
    return !!(await (await caches.open(nome)).match('index.html'));
  } catch {
    return false;
  }
}
