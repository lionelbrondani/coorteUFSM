// Novo exame: escolhe o paciente da lista sincronizada ou cadastra um provisório, e cria o rascunho.
import { dadosSincronizados } from '../fila.js';
import { novoExame, salvarRascunho } from '../exame.js';
import { esc } from '../util.js';
import { icone } from '../icones.js';

const norm = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const LIMITE = 50;
export const IDADE_MAXIMA_LISTA_MS = 120000;

// A lista guardada aparece na hora; com internet e lista de mais de 2 minutos, ela é atualizada em segundo plano.
export function precisaAtualizarLista({ dados, agora, online }) {
  if (!online) return false;
  const em = dados ? Date.parse(dados.servidorEm) : NaN;
  return !(agora - em <= IDADE_MAXIMA_LISTA_MS);
}

export function filtrarPacientes(pacientes, termo) {
  const t = norm(termo);
  const lista = (pacientes || []).filter(p => !t || [p.nome, p.codigo, p.escola].some(c => norm(c).includes(t)));
  return lista.slice(0, LIMITE);
}

export async function render(container, ctx) {
  let dados = await dadosSincronizados(ctx.conta.email);
  const onda = dados ? dados.onda : '';
  let modo = dados ? 'lista' : 'novo';
  let pintar = null; // redesenha a lista da busca (só no modo lista)
  const atualizar = !!ctx.sinc && precisaAtualizarLista({ dados, agora: Date.now(), online: navigator.onLine });

  async function criar(origem) {
    const exame = novoExame({ conta: ctx.conta, onda, ...origem });
    try {
      await salvarRascunho(exame);
    } catch {
      ctx.avisar('Não foi possível salvar no aparelho. Libere espaço e tente de novo.', 'erro');
      return false;
    }
    ctx.navegar('exame', { idExame: exame.idExame });
    return true;
  }

  function desenharLista() {
    container.innerHTML = `
      <section class="cartao">
        <h1>Novo exame</h1>
        <p class="sub">Procure o paciente por nome, código ou escola.</p>
        <label class="campo campo-busca"><span>Buscar</span>${icone('buscar', 'p')}<input type="search" id="busca" autocomplete="off" placeholder="Nome, código ou escola"></label>
        <p class="ajuda" id="lista-estado" role="status"${atualizando ? '' : ' hidden'}>Atualizando a lista…</p>
        <ul class="lista" id="resultado"></ul>
        <div class="acoes-linha">
          <button type="button" class="btn-sec" id="btn-novo">${icone('paciente', 'p')}Paciente não está na lista</button>
          <button type="button" class="btn-texto" id="btn-cancelar">${icone('voltar', 'p')}Cancelar</button>
        </div>
      </section>`;
    const lista = container.querySelector('#resultado');
    pintar = () => {
      const achados = filtrarPacientes(dados.pacientes, container.querySelector('#busca').value);
      lista.innerHTML = achados.length ? achados.map(p => `<li><span><strong>${esc(p.nome)}</strong><br>
        <span class="ajuda">${esc(p.codigo)}${p.escola ? ' · ' + esc(p.escola) : ''}</span></span>
        <button type="button" class="btn-pri btn-pequeno" data-codigo="${esc(p.codigo)}">Escolher</button></li>`).join('')
        : '<li class="ajuda">Nenhum paciente encontrado.</li>';
    };
    pintar();
    container.querySelector('#busca').addEventListener('input', pintar);
    lista.addEventListener('click', e => {
      const b = e.target.closest('[data-codigo]');
      if (!b) return;
      b.disabled = true;
      criar({ paciente: dados.pacientes.find(p => p.codigo === b.dataset.codigo) }).then(ok => { if (!ok) b.disabled = false; });
    });
    container.querySelector('#btn-novo').addEventListener('click', () => { modo = 'novo'; pintar = null; desenhar(); });
    container.querySelector('#btn-cancelar').addEventListener('click', () => ctx.navegar('inicio'));
  }

  function desenharNovo() {
    container.innerHTML = `
      <section class="cartao">
        <h1>Paciente não está na lista</h1>
        ${dados ? '' : '<div class="info-texto">A lista de pacientes ainda não foi baixada neste aparelho. Cadastre o paciente aqui; o professor confere depois.</div>'}
        <form id="form-novo">
          <label class="campo"><span>Nome *</span><input type="text" name="nome" required autocomplete="off"></label>
          <label class="campo"><span>Data de nascimento *</span><input type="date" name="nascimento" required></label>
          <label class="campo"><span>Sexo</span><select name="sexo"><option value="">Não informado</option><option value="F">Feminino</option><option value="M">Masculino</option></select></label>
          <label class="campo"><span>WhatsApp</span><input type="tel" name="whatsapp" autocomplete="off"></label>
          <label class="campo"><span>Responsável</span><input type="text" name="responsavel" autocomplete="off"></label>
          <label class="campo"><span>Telefone do responsável</span><input type="tel" name="telefoneResponsavel" autocomplete="off"></label>
          <label class="campo"><span>Escola</span><input type="text" name="escola" autocomplete="off"></label>
          <div class="acoes-linha">
            <button type="submit" class="btn-pri">Começar exame</button>
            ${dados ? '<button type="button" class="btn-sec" id="btn-lista">Voltar à lista</button>' : ''}
            <button type="button" class="btn-texto" id="btn-cancelar">${icone('voltar', 'p')}Cancelar</button>
          </div>
        </form>
      </section>`;
    container.querySelector('#form-novo').addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(e.target);
      const campo = n => String(f.get(n) ?? '').trim();
      const pacienteNovo = {};
      ['nome', 'nascimento', 'sexo', 'whatsapp', 'responsavel', 'telefoneResponsavel', 'escola'].forEach(n => { pacienteNovo[n] = campo(n); });
      if (!pacienteNovo.nome || !pacienteNovo.nascimento) return;
      const enviar = e.target.querySelector('[type=submit]');
      enviar.disabled = true;
      criar({ pacienteNovo }).then(ok => { if (!ok) enviar.disabled = false; });
    });
    const voltar = container.querySelector('#btn-lista');
    if (voltar) voltar.addEventListener('click', () => { modo = 'lista'; desenhar(); });
    container.querySelector('#btn-cancelar').addEventListener('click', () => ctx.navegar('inicio'));
  }

  function desenhar() { (modo === 'lista' ? desenharLista : desenharNovo)(); }

  // Atualização em segundo plano: nada espera a rede; ao terminar, a lista é redesenhada com o que foi digitado na busca.
  let atualizando = atualizar && !!dados;
  desenhar();
  if (atualizar) {
    ctx.sinc.sincronizarAgora().catch(() => null).then(async () => {
      atualizando = false;
      if (!container.isConnected) return;
      const novos = await dadosSincronizados(ctx.conta.email).catch(() => null);
      if (novos) dados = novos;
      const estado = container.querySelector('#lista-estado');
      if (estado) estado.hidden = true;
      if (modo === 'lista' && pintar && container.querySelector('#busca')) pintar();
    });
  }
}
