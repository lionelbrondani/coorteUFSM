// Quadrantes nas abas do exame (Supragengival, Subgengival e ICDAS): qual parte da boca aparece na tela e em que ordem
// o cursor anda. Só mostra e ordena; os dados continuam gravados por sítio e por face. Sem DOM: devolve dados e texto.
import { QUADRANTES, DENTES, faceInterna, sequenciaPeriograma, sequenciaQuadrante } from './esquema.js';

export const TODOS = 'todos';
export const VISTAS = [1, 2, 3, 4, TODOS];

const SUPERIORES = [[17, 16, 15, 14, 13, 12, 11], [21, 22, 23, 24, 25, 26, 27]];
const INFERIORES = [[47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37]];
const NOME_FACE = { V: 'vestibular', P: 'palatina', L: 'lingual' };

const dentesDe = q => QUADRANTES.find(x => x.q === q).dentes;

// Valor do atributo data-quadrante ('1'…'4' ou 'todos').
export function lerVista(texto) {
  return texto === TODOS ? TODOS : Number(texto);
}

export function dentesDaVista(vista) {
  return vista === TODOS ? DENTES.slice() : dentesDe(vista).slice();
}

// Faixas do Supragengival e do Subgengival: título, face e os dentes de cada metade.
export function faixasDaVista(vista) {
  if (vista === TODOS) {
    return [
      { titulo: 'Superior · vestibular', face: 'V', metades: SUPERIORES },
      { titulo: 'Superior · palatina', face: 'P', metades: SUPERIORES },
      { titulo: 'Inferior · vestibular', face: 'V', metades: INFERIORES },
      { titulo: 'Inferior · lingual', face: 'L', metades: INFERIORES },
    ];
  }
  const dentes = dentesDe(vista);
  return ['V', faceInterna(dentes[0])].map(face => ({ titulo: `Quadrante ${vista} · ${NOME_FACE[face]}`, face, metades: [dentes] }));
}

// Arcadas do ICDAS (sem faces): título e os dentes de cada metade.
export function arcadasDaVista(vista) {
  if (vista === TODOS) return [{ titulo: 'Superior', metades: SUPERIORES }, { titulo: 'Inferior', metades: INFERIORES }];
  return [{ titulo: `Quadrante ${vista}`, metades: [dentesDe(vista)] }];
}

// Ordem do teclado do Subgengival: na boca toda, a de sempre (por arcada); num quadrante, só ele.
export function sequenciaDaVista(dentes, vista) {
  return vista === TODOS ? sequenciaPeriograma(dentes) : sequenciaQuadrante(dentes, vista);
}

const preenchido = v => v !== undefined && v !== '';

// Todo sítio examinável do quadrante com PS e NIC (SS vazio é "sem sangramento"). Sem dente examinável: completo.
export function quadranteCompleto(exame, q) {
  const sub = exame.sub || {};
  const ps = sub.ps || {};
  const nic = sub.nic || {};
  return sequenciaQuadrante(exame.dentes, q).every(s => preenchido(ps[s.chave]) && preenchido(nic[s.chave]));
}

// Botões que ganham ✓ no Subgengival: quadrantes completos e, com os quatro, a boca toda.
export function vistasCompletasSub(exame) {
  const completas = new Set(QUADRANTES.map(x => x.q).filter(q => quadranteCompleto(exame, q)));
  if (completas.size === QUADRANTES.length) completas.add(TODOS);
  return completas;
}

// Ao abrir o Subgengival: o primeiro quadrante incompleto; tudo completo, o Q1.
export function vistaInicialSub(exame) {
  const q = QUADRANTES.map(x => x.q).find(n => !quadranteCompleto(exame, n));
  return q || 1;
}

// Escolha de cada aba, por exame, enquanto o app está aberto (não vai para o rascunho).
const guardadas = new Map();

export function vistaGuardada(aba, idExame) {
  return guardadas.get(`${aba}:${idExame}`);
}

export function guardarVista(aba, idExame, vista) {
  guardadas.set(`${aba}:${idExame}`, vista);
}

// Faixa com os botões Q1–Q4 e Boca toda.
export function seletorQuadrantesHtml(vista, completas = new Set()) {
  const ok = v => (completas.has(v) ? '<span class="ok" aria-label="completo">✓</span>' : '');
  const botao = (v, conteudo) => `<button type="button" role="radio" class="botao-quadrante${v === vista ? ' ativo' : ''}" data-quadrante="${v}" aria-checked="${v === vista}">${conteudo}${ok(v)}</button>`;
  return `<div class="seletor-quadrantes" role="radiogroup" aria-label="Quadrante">${
    QUADRANTES.map(x => botao(x.q, `<b>Q${x.q}</b><small>${x.dentes[0]}–${x.dentes[x.dentes.length - 1]}</small>`)).join('')
  }${botao(TODOS, '<b>Boca toda</b>')}</div>`;
}
