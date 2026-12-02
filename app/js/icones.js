// Ícones de traço, de uma cor (a do texto). Os desenhos ficam no index.html como <symbol id="i-nome">.
export const NOMES_ICONES = ['mais', 'lista', 'painel', 'pessoas', 'paciente', 'baixar', 'subir', 'sair', 'seta', 'voltar',
  'nuvem', 'id', 'dente', 'buscar', 'pdf', 'supra', 'sub', 'icdas', 'revisar', 'fechar'];

export function icone(nome, classe = '') {
  return `<svg class="ic${classe ? ' ' + classe : ''}" aria-hidden="true"><use href="#i-${nome}"/></svg>`;
}
