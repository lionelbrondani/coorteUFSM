// Configuração do app e listas de apoio (copiadas da Ficha PED).
const URL_APPS_SCRIPT = 'https://script.google.com/macros/s/AKfycbxAVzSAKH2uZ-BzIRUnJVbLiQmzQ1ig7HPmzpbJZ8d9DsSNdDd0ynldFz88nLgt5CP2/exec'; // substituído na publicação

const local = typeof location !== 'undefined' ? ['localhost', '127.0.0.1'].includes(location.hostname) : true;

export const CONFIG = {
  urlApi: local ? '/api' : URL_APPS_SCRIPT,
  versao: '1.1.0',
  horasBloqueio: 12,
  intervaloSincMs: 60000,
};

export const ICDAS = [
  { s: '0', texto: 'hígido' },
  { s: '1', texto: 'lesão de mancha branca visível após 5s de secagem com ar (pigmento restrito ao fundo de sulco em superfícies oclusais)' },
  { s: '2', texto: 'lesão de mancha branca visível em superfície úmida (pigmento que ultrapassa o fundo de sulco em superfícies oclusais)' },
  { s: '3', texto: 'lesão cavitada restrita ao esmalte' },
  { s: '4', texto: 'sombreamento em dentina' },
  { s: '5', texto: 'lesão cavitada em dentina que atinge menos da metade da superfície avaliada' },
  { s: '6', texto: 'lesão cavitada em dentina que atinge mais da metade da superfície avaliada' },
];

export const ATIVIDADE = [
  { v: 'a', texto: 'Ativa (a)' },
  { v: 'i', texto: 'Inativa (i)' },
];

export const RESTAURACOES = [
  { c: 'CIV', texto: 'Cimento de ionômero de vidro' },
  { c: 'RC', texto: 'Resina composta' },
  { c: 'AMG', texto: 'Amálgama de prata' },
  { c: 'RP', texto: 'Restauração provisória, temporária (IRM, Cavit, Coltosol...)' },
];


export const CORES = {
  placa: '#ffd43b',
  sangramento: '#e03131',
  icdas0: '#d3f9d8',
  icdas12: '#fff3bf',
  icdas34: '#ffc078',
  icdas56: '#ff8787',
  restauracao: '#a5d8ff',
  marcador: '#1d3557',
  frp: '#7048e8',
  ss: '#e03131',
};
