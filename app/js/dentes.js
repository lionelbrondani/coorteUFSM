// Número e estado de cada dente: lógica pura, sem DOM.
// O exame guarda sempre a posição do permanente (15); trocar pelo decíduo só muda o estado para 'd' e o número mostrado (55).

// Decíduo correspondente (51–55 etc.); os molares permanentes (6 e 7) não têm.
export function numeroDeciduo(d) {
  const q = Math.floor(Number(d) / 10);
  const pos = Number(d) % 10;
  return pos <= 5 ? String((q + 4) * 10 + pos) : '';
}

// Número do dente que está na boca.
export function numeroNaBoca(dentes, d) {
  return (((dentes || {})[d] === 'd') && numeroDeciduo(d)) || String(d);
}

const PROXIMO = { p: 'a', a: 'x', x: 'p', d: 'a' };

export function proximoEstado(estado) {
  return PROXIMO[estado] || 'p';
}

export function alternarDeciduo(dentes, d) {
  if (!numeroDeciduo(d)) return;
  dentes[d] = dentes[d] === 'd' ? 'p' : 'd';
}
