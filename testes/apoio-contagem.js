// Conta as chamadas do servidor simulado aos serviços do Google: cada uma é uma ida aos servidores do Google no Apps Script.
// `s` é o retorno de carregarServidor. Envolve os serviços uma vez; `zerar()` recomeça a contagem.
export function contarServicos(s) {
  const contagem = { openById: 0, getValues: 0, setValues: 0, appendRow: 0, flush: 0, lock: 0 };
  const zerar = () => { Object.keys(contagem).forEach(k => { contagem[k] = 0; }); };

  function embrulharAba(sh) {
    if (!sh || sh.__contada) return sh;
    sh.__contada = true;
    const getRange = sh.getRange.bind(sh);
    sh.getRange = (...a) => {
      const r = getRange(...a);
      const getValues = r.getValues.bind(r);
      const setValues = r.setValues.bind(r);
      r.getValues = () => { contagem.getValues += 1; return getValues(); };
      r.setValues = v => { contagem.setValues += 1; return setValues(v); };
      return r;
    };
    const appendRow = sh.appendRow.bind(sh);
    sh.appendRow = v => { contagem.appendRow += 1; return appendRow(v); };
    return sh;
  }

  function embrulharPlanilha(ss) {
    if (!ss || ss.__contada) return ss;
    ss.__contada = true;
    const getSheetByName = ss.getSheetByName.bind(ss);
    ss.getSheetByName = n => embrulharAba(getSheetByName(n));
    if (ss.getSheets) {
      const getSheets = ss.getSheets.bind(ss);
      ss.getSheets = () => getSheets().map(embrulharAba);
    }
    return ss;
  }

  const SA = s.ctx.SpreadsheetApp;
  const openById = SA.openById.bind(SA);
  SA.openById = id => { contagem.openById += 1; return embrulharPlanilha(openById(id)); };
  const flush = SA.flush.bind(SA);
  SA.flush = () => { contagem.flush += 1; return flush(); };
  const LS = s.ctx.LockService;
  const getScriptLock = LS.getScriptLock.bind(LS);
  LS.getScriptLock = () => { contagem.lock += 1; return getScriptLock(); };

  return { contagem, zerar };
}
