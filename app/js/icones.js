// Ícones de traço, de uma cor (a do texto). Os desenhos ficam no index.html como <symbol id="i-nome">.
export const NOMES_ICONES = ['mais', 'lista', 'painel', 'pessoas', 'paciente', 'baixar', 'subir', 'sair', 'seta', 'voltar',
  'nuvem', 'id', 'dente', 'buscar', 'pdf', 'supra', 'sub', 'icdas', 'revisar', 'fechar'];

export function icone(nome, classe = '') {
  return `<svg class="ic${classe ? ' ' + classe : ''}" aria-hidden="true"><use href="#i-${nome}"/></svg>`;
}

// Sorriso da Coorte (o mesmo de icones/sorriso.svg), para enfeitar a faixa sem uma requisição a mais.
export function sorriso() {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 0 102 71" fill="none">'
    + '<path d="M5 19.4a45 45 0 0 0 90 0" stroke="currentColor" stroke-width="10"/>'
    + '<circle cx="95" cy="5.8" r="5.8" fill="currentColor"/></svg>';
}

// Cartão-linha de navegação: ícone, título, uma linha de explicação e a seta (tela inicial e painel do professor).
export function linhaNav(ir, nome, titulo, texto) {
  return `<button type="button" class="linha-nav" data-ir="${ir}"><span class="linha-nav-ic">${icone(nome)}</span>`
    + `<span class="linha-nav-texto"><b>${titulo}</b><span>${texto}</span></span>${icone('seta')}</button>`;
}
