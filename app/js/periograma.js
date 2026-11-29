// Periograma por teclado (PS / NIC / SS): lógica pura, sem DOM.
// estado = { indice, campo: 'ps' | 'nic' }; sequencia vem de sequenciaPeriograma(exame.dentes).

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
  sub[estado.campo][sitio.chave] = Number(valor);
  if (estado.campo === 'ps') {
    estado.campo = 'nic';
  } else {
    estado.indice += 1;
    estado.campo = 'ps';
  }
}

export function alternarSS(estado, sequencia, sub) {
  const sitio = sequencia[estado.indice];
  if (sitio) alternarSSDe(sub, sitio.chave);
}

// Sangramento de um sítio qualquer (toque na casa da linha SS), sem mexer no cursor.
export function alternarSSDe(sub, chave) {
  garantir(sub);
  if (sub.ss[chave]) delete sub.ss[chave];
  else sub.ss[chave] = 1;
}

// Não apaga valores. No fim da sequência, volta ao último sítio em nic.
export function voltar(estado) {
  if (estado.campo === 'nic') {
    estado.campo = 'ps';
  } else if (estado.indice > 0) {
    estado.indice -= 1;
    estado.campo = 'nic';
  }
}

export function irPara(estado, indice, campo = 'ps') {
  estado.indice = indice;
  estado.campo = campo;
}
