/*
 * Cobrança em PDF (Compromissos → Me devem → Cobrar → “Gerar PDF”): uma folha limpa, com quem cobra, o que está sendo cobrado,
 * os valores e a chave Pix, para mandar (WhatsApp, e-mail) a quem deve. Reaproveita o gerador e a janela de PDF do app.
 * d: {from, person, scope, sum, openTotal, rows: [{title, detail, amount}], pix}
 */
import {todayKey, formatDateFull} from '../domain/dates.js';
import {fmtMoney} from '../domain/money.js';
import {pdfReady, pdfWriter, showPdf} from './pdf.js';

function slug(s){ return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pessoa'; }

export async function showChargePdf(d){
  if (!(await pdfReady())) return false;
  var w = pdfWriter('Cobrança · ' + d.person, (d.from ? d.from + '  ·  ' : '') + 'emitida em ' + formatDateFull(todayKey()));
  w.section('Resumo');
  w.row(['Para', d.person], [200, 300]);
  w.row(['O que está sendo cobrado', d.scope], [200, 300]);
  w.row(['Valor a pagar', fmtMoney(d.sum)], [200, 300], {bold: true});
  if (d.openTotal > d.sum) w.row(['Total em aberto', fmtMoney(d.openTotal)], [200, 300]);
  w.space(12);
  w.section('Itens cobrados');
  d.rows.forEach(function(r){
    w.row([r.title, fmtMoney(r.amount)], [380, 120], {bold: true});
    if (r.detail && r.detail !== fmtMoney(r.amount)) w.note(r.detail);   // sem repetir só o valor
    else w.space(4);
  });
  if (d.pix){
    w.space(8);
    w.section('Como pagar');
    w.row(['Chave Pix', d.pix], [90, 410]);
  }
  w.space(10);
  w.note('Quando puder, me avise. Obrigado!');
  w.footer();
  showPdf(w.doc, 'grana-leve-cobranca-' + slug(d.person) + '.pdf', 'Cobrança · ' + d.person);
  return true;
}
