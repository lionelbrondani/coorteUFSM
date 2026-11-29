// Banco local (IndexedDB). Cada função abre a própria transação e só resolve quando ela termina,
// de modo que uma gravação que falha no commit rejeita a Promise.
const NOME = 'coorte';
let conexao = null;

export function abrirBanco() {
  if (!conexao) {
    conexao = new Promise((resolve, reject) => {
      const pedido = globalThis.indexedDB.open(NOME, 1);
      pedido.onupgradeneeded = () => {
        const db = pedido.result;
        db.createObjectStore('contas', { keyPath: 'email' });
        db.createObjectStore('rascunhos', { keyPath: 'idExame' }).createIndex('email', 'email');
        db.createObjectStore('fila', { keyPath: 'idEnvio' }).createIndex('email', 'email');
        db.createObjectStore('cache', { keyPath: 'chave' });
      };
      pedido.onsuccess = () => resolve(pedido.result);
      pedido.onerror = () => reject(pedido.error);
      pedido.onblocked = () => reject(new Error('Banco local bloqueado por outra aba.'));
    }).catch(e => { conexao = null; throw e; });
  }
  return conexao;
}

// Executa `operacao(store)` numa transação e resolve com o resultado quando ela completa.
async function transacao(nome, modo, operacao) {
  const db = await abrirBanco();
  return new Promise((resolve, reject) => {
    let resultado;
    const t = db.transaction(nome, modo);
    t.oncomplete = () => resolve(resultado);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transação abortada.'));
    try {
      const pedido = operacao(t.objectStore(nome));
      pedido.onsuccess = () => { resultado = pedido.result; };
    } catch (e) {
      try { t.abort(); } catch { /* já encerrada */ }
      reject(e);
    }
  });
}

export const obter = (store, chave) => transacao(store, 'readonly', s => s.get(chave));
export const gravar = (store, valor) => transacao(store, 'readwrite', s => s.put(valor));
export const remover = (store, chave) => transacao(store, 'readwrite', s => s.delete(chave));
export const listarPorEmail = (store, email) => transacao(store, 'readonly', s => s.index('email').getAll(email));

// Lê, muda e grava na mesma transação: nada escrito entre a leitura e a gravação se perde. Sem registro, não faz nada.
export async function atualizar(store, chave, mudar) {
  const db = await abrirBanco();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, 'readwrite');
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transação abortada.'));
    const s = t.objectStore(store);
    s.get(chave).onsuccess = e => {
      if (e.target.result === undefined) return;
      const novo = mudar(e.target.result);
      if (novo !== undefined) s.put(novo);
    };
  });
}

export async function pedirPersistencia() {
  const armazenamento = typeof navigator !== 'undefined' ? navigator.storage : null;
  if (!armazenamento || !armazenamento.persist) return false;
  try { return await armazenamento.persist(); } catch { return false; }
}

export const listar = store => transacao(store, 'readonly', s => s.getAll());
