// Decisões de navegação que não dependem da tela. Puras, para serem testadas sem navegador.

// precisaLogin significa "envio pausado", não "app trancado": o aluno continua trabalhando offline.
// 'login'  → leva à tela de entrada (uma vez por sessão do app, só online e nunca durante um exame)
// 'banner' → mostra o aviso fixo "sua sessão venceu"
// 'nada'   → nada a fazer
export function decidirAposSincronizar({ precisaLogin, online, telaAtual, jaCobrou = false }) {
  if (!precisaLogin) return 'nada';
  if (telaAtual === 'login') return 'nada';
  if (online && telaAtual !== 'exame' && !jaCobrou) return 'login';
  return 'banner';
}

export function textoBannerSessao(pendentes) {
  const n = Number(pendentes) || 0;
  if (n === 0) return 'Sua sessão venceu. Entre com internet para voltar a enviar exames.';
  if (n === 1) return 'Sua sessão venceu. Entre com internet para enviar o exame guardado.';
  return `Sua sessão venceu. Entre com internet para enviar os ${n} exames guardados.`;
}

// iPhone/iPad fora do app instalado: o Safari pode apagar dados guardados e o app instalado tem armazenamento separado.
export function precisaAvisoIos({ userAgent = '', maxTouchPoints = 0, plataforma = '', standaloneNav = false, standaloneCss = false }) {
  const ios = /iPad|iPhone|iPod/.test(userAgent) || (plataforma === 'MacIntel' && maxTouchPoints > 1);
  return ios && standaloneNav !== true && !standaloneCss;
}

export const TEXTO_AVISO_IOS = 'No iPhone/iPad, instale o app (Compartilhar → Adicionar à Tela de Início) e use sempre pelo ícone; dados guardados no Safari podem ser apagados.';

// Toque nas logos do topo: com conta, volta ao início (o rascunho do exame é gravado antes); sem conta ou durante o envio, nada.
export function destinoDaLogo({ temConta, enviando }) {
  if (!temConta || enviando) return null;
  return 'inicio';
}
