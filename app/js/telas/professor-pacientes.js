// Professor: cadastrar paciente da coorte.
import { esc } from '../util.js';
import { prepararProfessor, cabecalhoInterno, ligarNavegacao, aviso, mensagemDe } from './professor-comum.js';

const CAMPOS_PACIENTE = [
  ['nome', 'Nome *', 'text', true], ['nascimento', 'Nascimento *', 'date', true],
  ['whatsapp', 'WhatsApp', 'tel'], ['responsavel', 'Responsável', 'text'],
  ['telefoneResponsavel', 'Telefone do responsável', 'tel'], ['escola', 'Escola', 'text'],
  ['turma', 'Turma', 'text'], ['endereco', 'Bairro', 'text'],
];

export async function render(container, ctx) {
  const p = prepararProfessor(container, ctx, 'Pacientes');
  if (!p) return;
  const { api } = p;
  container.innerHTML = `    <section class="cartao" id="sec-paciente">${cabecalhoInterno('Pacientes')}<div id="av-paciente"></div>
      <form id="form-paciente">
        ${CAMPOS_PACIENTE.map(([n, rotulo, tipo, obrig]) => `<label class="campo"><span>${rotulo}</span><input type="${tipo}" name="${n}"${obrig ? ' required' : ''}></label>`).join('')}
        <label class="campo"><span>Sexo</span><select name="sexo"><option value="">—</option><option value="F">F</option><option value="M">M</option></select></label>
        <label class="campo"><span>Observações</span><textarea name="observacoes" rows="3"></textarea></label>
        <button type="submit" class="btn-pri">Cadastrar paciente</button>
      </form></section>`;
  ligarNavegacao(container, ctx);

  // ---- Paciente ----
  const avPaciente = container.querySelector('#av-paciente');
  container.querySelector('#form-paciente').addEventListener('submit', async ev => {
    ev.preventDefault();
    const form = ev.target;
    const f = new FormData(form);
    const paciente = {};
    for (const [chave, valor] of f.entries()) paciente[chave] = String(valor).trim();
    const botao = form.querySelector('button');
    botao.disabled = true;
    try {
      const r = await api('cadastrarPaciente', { paciente });
      aviso(avPaciente, `Paciente cadastrado. Código: <strong>${esc(r.codigo)}</strong>`, 'ok');
      form.reset();
    } catch (e) { if (!p.sessaoVenceu()) aviso(avPaciente, esc(mensagemDe(e)), 'erro'); }
    if (!p.sessaoVenceu()) botao.disabled = false;
  });
}
