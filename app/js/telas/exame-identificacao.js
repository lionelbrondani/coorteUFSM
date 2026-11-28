// Aba Identificação: data, examinador, anotador, peso, altura, aparelho ortodôntico e GPS.
import { esc } from '../util.js';

const OUTRO = '__outro__';

// '' quando vazio ou inválido; senão número (aceita vírgula).
export function numeroOuVazio(texto) {
  const t = String(texto ?? '').trim().replace(',', '.');
  if (!t) return '';
  const n = Number(t);
  return Number.isFinite(n) ? n : '';
}

export function render(container, ctxExame) {
  const { exame, alterar, somenteLeitura, dados } = ctxExame;
  const nomes = ((dados && dados.usuarios) || []).map(u => u.nome);
  const bloqueio = somenteLeitura ? 'disabled' : '';

  // Examinador/anotador: lista de usuários + "Outro" com texto livre (anotador pode ficar vazio).
  function campoPessoa(chave, rotulo, vazioOk) {
    const valor = exame[chave] || '';
    if (!nomes.length) {
      return `<label class="campo"><span>${rotulo}</span><input type="text" data-texto="${chave}" value="${esc(valor)}" ${bloqueio}></label>`;
    }
    const naLista = nomes.includes(valor);
    const outro = valor !== '' && !naLista;
    return `<div class="campo"><span>${rotulo}</span>
      <select data-pessoa="${chave}" ${bloqueio}>
        ${vazioOk || valor === '' ? `<option value="" ${valor === '' ? 'selected' : ''}>${vazioOk ? 'Nenhum' : 'Escolha…'}</option>` : ''}
        ${nomes.map(n => `<option value="${esc(n)}" ${n === valor ? 'selected' : ''}>${esc(n)}</option>`).join('')}
        <option value="${OUTRO}" ${outro ? 'selected' : ''}>Outro</option>
      </select>
      <input type="text" data-outro="${chave}" placeholder="Nome" value="${outro ? esc(valor) : ''}" ${outro ? '' : 'hidden'} ${bloqueio}></div>`;
  }

  container.innerHTML = `
    <h2>Identificação</h2>
    <label class="campo"><span>Data do exame</span><input type="date" data-campo="dataExame" value="${esc(exame.dataExame)}" ${bloqueio}></label>
    ${campoPessoa('examinador', 'Examinador', false)}
    ${campoPessoa('anotador', 'Anotador', true)}
    <label class="campo"><span>Peso (kg)</span><input type="text" inputmode="decimal" data-numero="peso" value="${esc(exame.peso)}" ${bloqueio}></label>
    <label class="campo"><span>Altura (cm)</span><input type="text" inputmode="decimal" data-numero="altura" value="${esc(exame.altura)}" ${bloqueio}></label>
    <div class="campo"><span>Aparelho ortodôntico</span>
      <div class="abas">
        <button type="button" data-orto="0" class="${exame.aparelhoOrto === 0 ? 'ativo' : ''}" ${bloqueio}>Não</button>
        <button type="button" data-orto="1" class="${exame.aparelhoOrto === 1 ? 'ativo' : ''}" ${bloqueio}>Sim</button>
      </div></div>
    <p class="ajuda" id="estado-gps">Localização: aguardando…</p>`;

  const $gps = container.querySelector('#estado-gps');
  const textoGps = g => { $gps.textContent = g ? 'Localização registrada' : 'Sem localização'; };
  if (exame.gps !== undefined) textoGps(exame.gps);
  else ctxExame.gpsPronto.then(g => { if ($gps.isConnected) textoGps(g); });

  container.querySelector('[data-campo=dataExame]').addEventListener('change', e => {
    if (e.target.value) alterar(x => { x.dataExame = e.target.value; });
  });
  container.querySelectorAll('[data-numero]').forEach(i => i.addEventListener('input', () =>
    alterar(x => { x[i.dataset.numero] = numeroOuVazio(i.value); })));
  container.querySelectorAll('[data-texto]').forEach(i => i.addEventListener('input', () =>
    alterar(x => { x[i.dataset.texto] = i.value.trim(); })));
  container.querySelectorAll('[data-pessoa]').forEach(s => s.addEventListener('change', () => {
    const chave = s.dataset.pessoa;
    const texto = container.querySelector(`[data-outro="${chave}"]`);
    const outro = s.value === OUTRO;
    texto.hidden = !outro;
    if (outro) { texto.focus(); alterar(x => { x[chave] = texto.value.trim(); }); }
    else alterar(x => { x[chave] = s.value; });
  }));
  container.querySelectorAll('[data-outro]').forEach(i => i.addEventListener('input', () =>
    alterar(x => { x[i.dataset.outro] = i.value.trim(); })));
  container.querySelectorAll('[data-orto]').forEach(b => b.addEventListener('click', () => {
    alterar(x => { x.aparelhoOrto = Number(b.dataset.orto); });
    container.querySelectorAll('[data-orto]').forEach(o => o.classList.toggle('ativo', o === b));
  }));
}
