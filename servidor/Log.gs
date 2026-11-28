/* Registro de eventos na aba Log. Nunca lança exceção: o log não pode impedir o uso. */
function registrar_(idUsuario, acao, alvo, detalhe) {
  try {
    acrescentarObjeto_(abaSistema_('Log'), {
      quando: new Date().toISOString(),
      idUsuario: idUsuario || '',
      acao: acao || '',
      alvo: alvo || '',
      detalhe: detalhe || '',
    });
  } catch (e) { /* ignorado de propósito */ }
}
