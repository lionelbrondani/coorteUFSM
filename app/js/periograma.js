// Periograma por teclado (PS / NIC / SS): lógica pura, sem DOM.
// estado = { indice, campo: 'ps' | 'nic' | 'ss' }; sequencia vem de sequenciaPeriograma ou sequenciaQuadrante. Ordem: PS, NIC, SS.

function garantir(sub) {
  ['ps', 'nic', 'ss'].forEach(k => { if (!sub[k]) sub[k] = {}; });
}

// Começa no primeiro sítio sem PS; tudo preenchido leva ao fim (indice === sequencia.length).
export function criarEstadoPerio(sequencia, sub) {
  const ps = (sub && sub.ps) || {};
  const i = sequencia.findIndex(s => ps[s.chave] === undefined || ps[s.chave] === '');
  return { indice: i < 0 ? sequencia.length : i, campo: 'ps' };
}

// Número digitado: PS → NIC do mesmo sítio → SS do mesmo sítio. No passo SS, o número quer dizer "sem sangramento":
// vai ao próximo sítio e já é o PS dele (no último sítio, só vai ao fim, sem gravar).
export function digitar(estado, sequencia, sub, valor) {
  if (!sequencia[estado.indice]) return;
  if (estado.campo === 'ss') {
    estado.indice += 1;
    estado.campo = 'ps';
    if (!sequencia[estado.indice]) return;
  }
  garantir(sub);
  sub[estado.campo][sequencia[estado.indice].chave] = Number(valor);
  estado.campo = estado.campo === 'ps' ? 'nic' : 'ss';
}

// Índice do sítio que o botão SS marca (o do cursor), ou -1 no fim.
export function sitioDoSS(estado, sequencia) {
  return sequencia[estado.indice] ? estado.indice : -1;
}

// Tecla SS: alterna o sangramento do sítio do cursor. No passo SS, segue para o PS do próximo sítio.
export function alternarSS(estado, sequencia, sub) {
  const i = sitioDoSS(estado, sequencia);
  if (i < 0) return;
  alternarSSDe(sub, sequencia[i].chave);
  if (estado.campo === 'ss') {
    estado.indice += 1;
    estado.campo = 'ps';
  }
}

// Sangramento de um sítio qualquer (toque na casa da linha SS), sem mexer no cursor.
export function alternarSSDe(sub, chave) {
  garantir(sub);
  if (sub.ss[chave]) delete sub.ss[chave];
  else sub.ss[chave] = 1;
}

// Não apaga valores. Anda para trás passando pela SS: ss → nic → ps → ss do sítio anterior (também a partir do fim).
export function voltar(estado) {
  if (estado.campo === 'ss') estado.campo = 'nic';
  else if (estado.campo === 'nic') estado.campo = 'ps';
  else if (estado.indice > 0) {
    estado.indice -= 1;
    estado.campo = 'ss';
  }
}

export function irPara(estado, indice, campo = 'ps') {
  estado.indice = indice;
  estado.campo = campo;
}
