import test from 'node:test';
import assert from 'node:assert/strict';
import { lerArquivoBackup } from '../app/js/backup.js';

const MSG = 'Arquivo não é uma cópia de segurança da coorte.';

test('lerArquivoBackup devolve a fila de um backup válido', () => {
  const fila = [{ idEnvio: 'a' }, { idEnvio: 'b' }];
  const texto = JSON.stringify({ tipo: 'coorte-backup', versao: 1, geradoEm: 'x', email: 'a@b.c', fila, rascunhos: [] });
  assert.deepEqual(lerArquivoBackup(texto), fila);
});

test('lerArquivoBackup recusa outro tipo, outra versão, fila ausente e JSON inválido', () => {
  assert.throws(() => lerArquivoBackup(JSON.stringify({ tipo: 'outro' })), { message: MSG });
  assert.throws(() => lerArquivoBackup(JSON.stringify({ tipo: 'coorte-backup', versao: 2, fila: [] })), { message: MSG });
  assert.throws(() => lerArquivoBackup(JSON.stringify({ tipo: 'coorte-backup', versao: 1 })), { message: MSG });
  assert.throws(() => lerArquivoBackup('{não é json'), { message: MSG });
  assert.throws(() => lerArquivoBackup('null'), { message: MSG });
});
