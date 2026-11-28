// Marcação supragengival (IPV / ISG / FRP): lógica pura, sem DOM.
import { examinavel } from './esquema.js';

// Alterna a marca do índice no sítio. Devolve o novo estado; dente não examinável não altera e devolve false.
export function alternarMarca(exame, indice, chave) {
  const dente = parseInt(chave, 10);
  if (!examinavel(exame.dentes[dente])) return false;
  if (!exame.supra) exame.supra = {};
  if (!exame.supra[indice]) exame.supra[indice] = {};
  const marcas = exame.supra[indice];
  if (marcas[chave]) {
    delete marcas[chave];
    return false;
  }
  marcas[chave] = 1;
  return true;
}
