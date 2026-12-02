// Botão voltar do celular: antes de sair do app, pergunta. Sem DOM direto (janela e histórico entram por parâmetro).
// Uma entrada "guarda" no histórico segura o primeiro voltar; ela só é criada depois de um toque, porque o Chrome
// no Android ignora no voltar as entradas criadas sem toque. Um site instalado não consegue se fechar sozinho:
// com o diálogo aberto (guarda consumida), o próximo voltar do sistema fecha o app.
const GUARDA = { coorteGuarda: true };

export function instalarGuardaVoltar({
  janela, historico, mostrarDialogo, aoSair,
  visivel = () => document.visibilityState === 'visible',
  esperar = ms => new Promise(r => setTimeout(r, ms)),
}) {
  // Há guarda no histórico. Depois de recarregar (ou do "Atualizar"), o navegador continua na guarda de antes.
  let armada = !!(historico.state && historico.state.coorteGuarda);
  let perguntando = false; // diálogo aberto ou saída pedida: nenhuma guarda nova

  function armar() {
    if (armada || perguntando) return;
    historico.pushState(GUARDA, '');
    armada = true;
  }

  function ficar() {
    perguntando = false;
    armar();
  }

  async function sair() {
    await aoSair();
    historico.back();
    await esperar(300);
    return visivel() ? 'ainda-aqui' : 'saiu';
  }

  function aoVoltar(e) {
    if (!armada || perguntando) return;
    if (e && e.state && e.state.coorteGuarda) return; // avançou de volta para a guarda
    armada = false;
    perguntando = true;
    mostrarDialogo({ ficar, sair });
  }

  janela.addEventListener('pointerdown', armar, true);
  janela.addEventListener('keydown', armar, true);
  janela.addEventListener('popstate', aoVoltar);

  return {
    desligar() {
      janela.removeEventListener('pointerdown', armar, true);
      janela.removeEventListener('keydown', armar, true);
      janela.removeEventListener('popstate', aoVoltar);
    },
  };
}
