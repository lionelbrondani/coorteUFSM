// Aba Dentes: grade dos 28 dentes; o toque cicla presente → ausente → decíduo → não examinável.
import { CICLO_ESTADO } from '../esquema.js';

const QUADRANTES = [
  { nome: 'Superior direito', dentes: [17, 16, 15, 14, 13, 12, 11] },
  { nome: 'Superior esquerdo', dentes: [21, 22, 23, 24, 25, 26, 27] },
  { nome: 'Inferior direito', dentes: [47, 46, 45, 44, 43, 42, 41] },
  { nome: 'Inferior esquerdo', dentes: [31, 32, 33, 34, 35, 36, 37] },
];
const ROTULOS = { p: 'presente', a: 'ausente', d: 'decíduo', x: 'não examin.' };

// Decíduo equivalente (51–55 etc.); molares permanentes (6 e 7) não têm decíduo correspondente.
export function numeroDeciduo(d) {
  const q = Math.floor(d / 10);
  const pos = d % 10;
  return pos <= 5 ? String((q + 4) * 10 + pos) : '';
}

export function render(container, ctxExame) {
  const { exame, alterar, somenteLeitura } = ctxExame;

  function pintar(b, d) {
    const estado = exame.dentes[d];
    b.className = `dente dente-${estado}`;
    b.querySelector('.dente-rotulo').textContent = estado === 'd' && numeroDeciduo(d) ? numeroDeciduo(d) : ROTULOS[estado];
    b.setAttribute('aria-label', `Dente ${d}: ${ROTULOS[estado]}`);
  }

  container.innerHTML = `<h2>Dentes</h2>
    <p class="sub">Toque no dente para mudar: presente, ausente, decíduo, não examinável. Ausente e não examinável são pulados nas etapas seguintes.</p>
    <div class="quadrantes">${QUADRANTES.map(q => `<div class="quadrante"><div class="ajuda">${q.nome}</div>
      <div class="dentes-linha">${q.dentes.map(d => `<button type="button" class="dente" data-dente="${d}" ${somenteLeitura ? 'disabled' : ''}>
        <span class="dente-num">${d}</span><span class="dente-rotulo"></span></button>`).join('')}</div></div>`).join('')}</div>`;
  container.querySelectorAll('[data-dente]').forEach(b => {
    const d = b.dataset.dente;
    pintar(b, d);
    b.addEventListener('click', () => {
      const prox = CICLO_ESTADO[(CICLO_ESTADO.indexOf(exame.dentes[d]) + 1) % CICLO_ESTADO.length];
      alterar(x => { x.dentes[d] = prox; });
      pintar(b, d);
    });
  });
}
