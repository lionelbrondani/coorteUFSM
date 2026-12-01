// Aba Dentes: grade dos 28 dentes; o toque cicla presente → ausente → não examinável; o botão embaixo troca pelo decíduo.
import { numeroDeciduo, numeroNaBoca, proximoEstado, alternarDeciduo } from '../dentes.js';

const QUADRANTES = [
  { nome: 'Superior direito', dentes: [17, 16, 15, 14, 13, 12, 11] },
  { nome: 'Superior esquerdo', dentes: [21, 22, 23, 24, 25, 26, 27] },
  { nome: 'Inferior direito', dentes: [47, 46, 45, 44, 43, 42, 41] },
  { nome: 'Inferior esquerdo', dentes: [31, 32, 33, 34, 35, 36, 37] },
];
const ROTULOS = { p: 'presente', a: 'ausente', d: 'decíduo', x: 'não examin.' };

export function render(container, ctxExame) {
  const { exame, alterar, somenteLeitura } = ctxExame;

  function pintar(b, d) {
    const estado = exame.dentes[d];
    b.className = `dente dente-${estado}`;
    b.querySelector('.dente-rotulo').textContent = ROTULOS[estado];
    b.querySelector('.dente-num').textContent = numeroNaBoca(exame.dentes, d);
    b.setAttribute('aria-label', `Dente ${numeroNaBoca(exame.dentes, d)}: ${ROTULOS[estado]}`);
    const troca = container.querySelector(`[data-deciduo="${d}"]`);
    if (!troca) return;
    const outro = estado === 'd' ? d : numeroDeciduo(d);
    troca.textContent = `⇄ ${outro}`;
    troca.setAttribute('aria-label', `Trocar o ${numeroNaBoca(exame.dentes, d)} pelo ${outro}`);
  }

  container.innerHTML = `<h2>Dentes</h2>
    <p class="sub">Toque no dente para mudar: presente, ausente, não examinável. Para usar o número do decíduo, toque no botão ⇄ embaixo do dente. Ausente e não examinável são pulados nas etapas seguintes.</p>
    <div class="quadrantes">${QUADRANTES.map(q => `<div class="quadrante"><div class="ajuda">${q.nome}</div>
      <div class="dentes-linha">${q.dentes.map(d => `<div class="dente-caixa"><button type="button" class="dente" data-dente="${d}" ${somenteLeitura ? 'disabled' : ''}>
        <span class="dente-num">${d}</span><span class="dente-rotulo"></span></button>${numeroDeciduo(d) && !somenteLeitura ? `<button type="button" class="dente-troca" data-deciduo="${d}"></button>` : ''}</div>`).join('')}</div></div>`).join('')}</div>`;
  container.querySelectorAll('[data-dente]').forEach(b => {
    const d = b.dataset.dente;
    pintar(b, d);
    b.addEventListener('click', () => {
      alterar(x => { x.dentes[d] = proximoEstado(x.dentes[d]); });
      pintar(b, d);
    });
    const troca = container.querySelector(`[data-deciduo="${d}"]`);
    if (troca) troca.addEventListener('click', () => {
      alterar(x => alternarDeciduo(x.dentes, d));
      pintar(b, d);
    });
  });
}
