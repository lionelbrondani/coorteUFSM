/* Registro de eventos na aba Log. Nunca lança exceção: o log não pode impedir o uso.
   Usa appendRow (atômico no Sheets), pois registrar_ também é chamado fora da trava. */
function registrar_(idUsuario, acao, alvo, detalhe) {
  try {
    const sh = abaSistema_('Log');
    const obj = {
      quando: new Date().toISOString(),
      idUsuario: idUsuario || '',
      acao: acao || '',
      alvo: alvo || '',
      detalhe: detalhe || '',
    };
    sh.appendRow(cabecalhoDe_(sh).map(function (c) { return textoSeguro_(obj[c]); }));
  } catch (e) { /* ignorado de propósito */ }
}
