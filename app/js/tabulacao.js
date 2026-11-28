// Colunas e linha da planilha COLETAS.
// Módulo compartilhado: só importa esquema.js e resumos.js; sem DOM.
import { DENTES, FACES_ICDAS, CODIGO_ESTADO, examinavel, sitiosDoDente } from './esquema.js';
import { calcularResumos } from './resumos.js';

export const COLUNAS_CONTROLE = [
  'idExame', 'versao', 'atual', 'codigoPaciente', 'pacienteProvisorio', 'onda', 'dataExame', 'idadeMeses',
  'sexo', 'aluno', 'examinador', 'anotador', 'latitude', 'longitude', 'precisaoGps', 'recebidoEm', 'versaoApp',
];
export const COLUNAS_CLINICAS = ['peso', 'altura', 'aparelhoOrto'];
// Bloco Q_ do questionário: vazio nesta fase; uma fase futura insere as colunas aqui.
export const COLUNAS_QUESTIONARIO = [];
export const CHAVES_RESUMOS = [
  'IPV_pct', 'ISG_pct', 'FRP_pct', 'SS_pct', 'PS_media', 'NIC_media', 'PS4mais',
  'ICDAS_lesoes', 'ICDAS_ativas', 'restauradas', 'dentesPresentes',
];

const SECOES_SUPRA = ['IPV', 'ISG', 'FRP'];
const SECOES_SUB = ['PS', 'NIC', 'SS'];
const SECOES_ICDAS = ['ICDAS', 'ATIV', 'REST'];

function chavesDeSitios() {
  const out = [];
  DENTES.forEach(function (d) { sitiosDoDente(d).forEach(function (s) { out.push(s.chave); }); });
  return out;
}

function chavesDeFaces() {
  const out = [];
  DENTES.forEach(function (d) { FACES_ICDAS.forEach(function (f) { out.push(d + '_' + f); }); });
  return out;
}

export function colunasColetas() {
  const sitios = chavesDeSitios();
  const faces = chavesDeFaces();
  let cols = COLUNAS_CONTROLE.concat(COLUNAS_CLINICAS, COLUNAS_QUESTIONARIO);
  SECOES_SUPRA.concat(SECOES_SUB).forEach(function (p) {
    cols = cols.concat(sitios.map(function (k) { return p + '_' + k; }));
  });
  SECOES_ICDAS.forEach(function (p) {
    cols = cols.concat(faces.map(function (k) { return p + '_' + k; }));
  });
  cols = cols.concat(CHAVES_RESUMOS);
  cols = cols.concat(DENTES.map(function (d) { return 'DENTE_' + d; }));
  cols.push('naoRealizadas');
  return cols;
}

function valorOuVazio(v) {
  return v === undefined || v === null ? '' : v;
}

function numeroOuVazio(v) {
  return v === undefined || v === null || v === '' ? '' : v;
}

export function linhaColetas(exame, meta) {
  const linha = {};
  colunasColetas().forEach(function (c) { linha[c] = ''; });
  const gps = exame.gps || {};
  const dentes = exame.dentes || {};
  const nao = exame.naoRealizadas || {};
  const supra = exame.supra || {};
  const sub = exame.sub || {};
  const icdas = exame.icdas || {};

  ['idExame', 'versao', 'atual', 'codigoPaciente', 'pacienteProvisorio', 'onda', 'idadeMeses', 'sexo', 'aluno', 'recebidoEm']
    .forEach(function (c) { linha[c] = valorOuVazio(meta[c]); });
  linha.dataExame = valorOuVazio(exame.dataExame);
  linha.examinador = valorOuVazio(exame.examinador);
  linha.anotador = valorOuVazio(exame.anotador);
  linha.latitude = valorOuVazio(gps.lat);
  linha.longitude = valorOuVazio(gps.lng);
  linha.precisaoGps = valorOuVazio(gps.precisao);
  linha.versaoApp = valorOuVazio(exame.versaoApp);
  COLUNAS_CLINICAS.forEach(function (c) { linha[c] = valorOuVazio(exame[c]); });

  DENTES.forEach(function (d) {
    linha['DENTE_' + d] = valorOuVazio(CODIGO_ESTADO[dentes[d]]);
    if (!examinavel(dentes[d])) return;
    sitiosDoDente(d).forEach(function (s) {
      if (!nao.supra) {
        SECOES_SUPRA.forEach(function (p) {
          const marcados = supra[p.toLowerCase()];
          linha[p + '_' + s.chave] = marcados && marcados[s.chave] ? 1 : 0;
        });
      }
      if (!nao.sub) {
        linha['PS_' + s.chave] = numeroOuVazio(sub.ps && sub.ps[s.chave]);
        linha['NIC_' + s.chave] = numeroOuVazio(sub.nic && sub.nic[s.chave]);
        linha['SS_' + s.chave] = sub.ss && sub.ss[s.chave] ? 1 : 0;
      }
    });
    if (!nao.icdas) {
      FACES_ICDAS.forEach(function (f) {
        const c = (icdas[d] && icdas[d][f]) || {};
        linha['ICDAS_' + d + '_' + f] = valorOuVazio(c.s);
        linha['ATIV_' + d + '_' + f] = valorOuVazio(c.a);
        linha['REST_' + d + '_' + f] = valorOuVazio(c.r);
      });
    }
  });

  const resumos = calcularResumos(exame);
  CHAVES_RESUMOS.forEach(function (k) { linha[k] = resumos[k]; });
  linha.naoRealizadas = Object.keys(nao).length ? JSON.stringify(nao) : '';
  return linha;
}
