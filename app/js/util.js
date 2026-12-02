// Funções de apoio usadas pelas telas.
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const dataBr = iso => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : iso || '—');
// Primeira palavra do nome, em maiúsculas, para a saudação ("OLÁ, ANA!"); vazio quando não há nome.
export const primeiroNome = nome => (String(nome ?? '').trim().split(/\s+/)[0] || '').toLocaleUpperCase('pt-BR');
// Linha pequena da faixa da tela inicial; sem onda conhecida (aparelho que nunca sincronizou), só a hashtag.
export const linhaDaFaixa = onda => (onda ? `#vempracoorte · Onda ${onda}` : '#vempracoorte');
export function textoContador(total, naOnda, onda) {
  if (!total) return 'Nenhum exame feito ainda';
  const feitos = total === 1 ? '1 exame feito' : `${total} exames feitos`;
  return onda ? `${feitos} · ${naOnda} nesta onda` : feitos;
}
