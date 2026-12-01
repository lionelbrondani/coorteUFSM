// Periograma por teclado (PS / NIC / SS): lógica pura, sem DOM.
// estado = { indice, campo: 'ps' | 'nic', ultimo? } (ultimo: sítio cujo NIC acabou de ser digitado); sequencia vem de sequenciaPeriograma(exame.dentes).

function garantir(sub) {
  ['ps', 'nic', 'ss'].forEach(k => { if (!sub[k]) sub[k] = {}; });
}

// Começa no primeiro sítio sem PS; tudo preenchido leva ao fim (indice === sequencia.length).
export function criarEstadoPerio(sequencia, sub) {
  const ps = (sub && sub.ps) || {};
  const i = sequencia.findIndex(s => ps[s.chave] === undefined || ps[s.chave] === '');
  return { indice: i < 0 ? sequencia.length : i, campo: 'ps' };
}

// Grava o valor (inteiro) no campo do cursor e avança: ps → nic do mesmo sítio; nic → próximo sítio em ps.
export function digitar(estado, sequencia, sub, valor) {
  const sitio = sequencia[estado.indice];
  if (!sitio) return;
  garantir(sub);
  delete estado.ultimo;
  sub[estado.campo][sitio.chave] = Number(valor);
  if (estado.campo === 'ps') {
    estado.campo = 'nic';
  } else {
    estado.ultimo = estado.indice;
    estado.indice += 1;
    estado.campo = 'ps';
  }
}

// Índice do sítio que o botão SS marca, ou -1. A ordem falada é PS, NIC, SS: logo depois do NIC, é o sítio
// que acabou; depois de começar outro sítio, tocar numa casa ou voltar, é o do cursor.
export function sitioDoSS(estado, sequencia) {
  const i = estado.ultimo !== undefined ? estado.ultimo : estado.indice;
  return sequencia[i] ? i : -1;
}

export function alternarSS(estado, sequencia, sub) {
  const i = sitioDoSS(estado, sequencia);
  if (i >= 0) alternarSSDe(sub, sequencia[i].chave);
}

// Sangramento de um sítio qualquer (toque na casa da linha SS), sem mexer no cursor.
export function alternarSSDe(sub, chave) {
  garantir(sub);
  if (sub.ss[chave]) delete sub.ss[chave];
  else sub.ss[chave] = 1;
}

// Não apaga valores. No fim da sequência, volta ao último sítio em nic.
export function voltar(estado) {
  delete estado.ultimo;
  if (estado.campo === 'nic') {
    estado.campo = 'ps';
  } else if (estado.indice > 0) {
    estado.indice -= 1;
    estado.campo = 'nic';
  }
}

export function irPara(estado, indice, campo = 'ps') {
  delete estado.ultimo;
  estado.indice = indice;
  estado.campo = campo;
}
