// Resumos do exame (percentuais e médias gravados em COLETAS).
// Módulo compartilhado: só importa esquema.js; sem DOM.
import { DENTES, FACES_ICDAS, examinavel, sitiosDoDente } from './esquema.js';

const VAZIO_RESUMOS = '';

function arredondarResumo(x, casas) {
  const f = Math.pow(10, casas);
  return Math.round(x * f) / f;
}

function temValorResumo(v) {
  return v !== undefined && v !== null && v !== '';
}

export function calcularResumos(exame) {
  const nao = exame.naoRealizadas || {};
  const supra = exame.supra || {};
  const sub = exame.sub || {};
  const icdas = exame.icdas || {};
  const dentes = exame.dentes || {};
  const examinaveis = DENTES.filter(function (d) { return examinavel(dentes[d]); });

  const chaves = [];
  examinaveis.forEach(function (d) {
    sitiosDoDente(d).forEach(function (s) { chaves.push(s.chave); });
  });

  // `sem`: sítios sem dado (célula apagada em COLETAS), fora da conta.
  const semDado = exame.semDado || {};
  function pct(marcados, sem) {
    const com = chaves.filter(function (k) { return !(sem && sem[k]); });
    if (!com.length) return VAZIO_RESUMOS;
    let n = 0;
    com.forEach(function (k) { if (marcados && marcados[k]) n++; });
    return arredondarResumo(n / com.length * 100, 1);
  }

  function media(valores) {
    let soma = 0, n = 0;
    chaves.forEach(function (k) {
      if (valores && temValorResumo(valores[k])) { soma += Number(valores[k]); n++; }
    });
    return n ? arredondarResumo(soma / n, 2) : VAZIO_RESUMOS;
  }

  let ps4 = 0;
  chaves.forEach(function (k) {
    if (sub.ps && temValorResumo(sub.ps[k]) && Number(sub.ps[k]) >= 4) ps4++;
  });

  let lesoes = 0, ativas = 0, restauradas = 0;
  examinaveis.forEach(function (d) {
    FACES_ICDAS.forEach(function (f) {
      const c = icdas[d] && icdas[d][f];
      if (!c) return;
      if (temValorResumo(c.s) && Number(c.s) >= 1) {
        lesoes++;
        if (c.a === 'a') ativas++;
      }
      if (temValorResumo(c.r)) restauradas++;
    });
  });

  const semSupra = !!nao.supra, semSub = !!nao.sub, semIcdas = !!nao.icdas;
  return {
    IPV_pct: semSupra ? VAZIO_RESUMOS : pct(supra.ipv, semDado.ipv),
    ISG_pct: semSupra ? VAZIO_RESUMOS : pct(supra.isg, semDado.isg),
    FRP_pct: semSupra ? VAZIO_RESUMOS : pct(supra.frp, semDado.frp),
    SS_pct: semSub ? VAZIO_RESUMOS : pct(sub.ss, semDado.ss),
    PS_media: semSub ? VAZIO_RESUMOS : media(sub.ps),
    NIC_media: semSub ? VAZIO_RESUMOS : media(sub.nic),
    PS4mais: semSub ? VAZIO_RESUMOS : ps4,
    ICDAS_lesoes: semIcdas ? VAZIO_RESUMOS : lesoes,
    ICDAS_ativas: semIcdas ? VAZIO_RESUMOS : ativas,
    restauradas: semIcdas ? VAZIO_RESUMOS : restauradas,
    dentesPresentes: examinaveis.length,
  };
}
