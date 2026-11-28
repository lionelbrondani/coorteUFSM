// Apoio aos testes: exame e meta de exemplo reutilizados por várias tarefas.
import { dentesPadrao } from '../app/js/esquema.js';

// Exame com os 28 dentes presentes e seções vazias; `sobrescrever` troca campos de primeiro nível.
export function exameDeTeste(sobrescrever) {
  return Object.assign({
    idExame: 'EXAME2345ABC', idEnvio: 'envio-0001', idUsuario: 'U1', email: 'aluno@exemplo.com',
    codigoPaciente: 'ABCD-2345', pacienteNovo: null,
    onda: 1, dataExame: '2026-11-28', iniciadoEm: '2026-11-28T10:00:00.000Z', atualizadoEm: '2026-11-28T10:30:00.000Z',
    gps: { lat: -29.7, lng: -53.7, precisao: 12 },
    examinador: 'Examinador Um', anotador: 'Anotador Um', peso: 60, altura: 160, aparelhoOrto: 0,
    dentes: dentesPadrao(),
    supra: { ipv: {}, isg: {}, frp: {} },
    sub: { ps: {}, nic: {}, ss: {} },
    icdas: {},
    naoRealizadas: {},
    versaoApp: '1.0.0',
  }, sobrescrever);
}

export function metaDeTeste() {
  return {
    idExame: 'EXAME2345ABC', versao: 1, atual: 1, codigoPaciente: 'ABCD-2345', pacienteProvisorio: 0,
    onda: 1, idadeMeses: 150, sexo: 'F', aluno: 'Aluno Um', recebidoEm: '2026-11-28T10:31:00.000Z',
  };
}
