// Área do professor: painel com os números e as quatro partes (cada uma na própria tela).
import { esc } from '../util.js';
import { linhaNav } from '../icones.js';
import { dadosSincronizados } from '../fila.js';
import { prepararProfessor, contagensDoPainel, ligarNavegacao } from './professor-comum.js';

const numerosHtml = c => [['exames', 'exames'], ['alunos', 'alunos'], ['pacientes', 'pacientes']]
  .map(([k, rotulo]) => `<div><span class="bebas">${c[k]}</span><span>${rotulo}</span></div>`).join('');

export async function render(container, ctx) {
  const p = prepararProfessor(container, ctx, 'Área do professor', { interna: false });
  if (!p) return;
  container.innerHTML = `
    <section class="faixa-marinho">
      <div class="faixa-bola" aria-hidden="true"></div>
      <div class="faixa-linha">${esc(ctx.conta.nome)}</div>
      <h1 class="bebas faixa-titulo">ÁREA DO PROFESSOR</h1>
      <div class="numeros" id="numeros">${numerosHtml(contagensDoPainel({ exames: null, usuarios: null, pacientes: null }))}</div>
    </section>
    <nav class="linhas-nav" aria-label="Área do professor">
      ${linhaNav('professor-exames', 'lista', 'Exames', 'Todos os exames, com busca e ficha')}
      ${linhaNav('professor-usuarios', 'pessoas', 'Alunos e professores', 'Criar conta, novo código, desativar')}
      ${linhaNav('professor-pacientes', 'paciente', 'Pacientes', 'Cadastrar paciente da coorte')}
      ${linhaNav('professor-backup', 'subir', 'Importar cópia de segurança', 'Enviar exames de um aparelho')}
    </nav>`;
  ligarNavegacao(container, ctx);

  const [exames, usuarios, dados] = await Promise.all([
    p.api('listarExames', {}).catch(() => null),
    p.api('listarUsuarios', {}).catch(() => null),
    dadosSincronizados(ctx.conta.email).catch(() => null),
  ]);
  const $numeros = container.querySelector('#numeros');
  if (p.sessaoVenceu() || !$numeros) return;
  $numeros.innerHTML = numerosHtml(contagensDoPainel({ exames, usuarios, pacientes: dados ? dados.pacientes : null }));
}
