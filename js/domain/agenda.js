/*
 * Vencimentos na agenda do celular: um arquivo .ics (iCalendar) que a agenda do Google, do iPhone e do Outlook sabem abrir.
 * Entram a fatura com valor em aberto e a conta fixa ainda não paga. Nunca leva valores: a agenda costuma ser compartilhada.
 * O identificador de cada vencimento não muda: abrir um arquivo mais novo atualiza o evento, sem repetir. Funções puras.
 */
import {invoiceDates, invoiceKeys, invoiceLeft, invoiceStatus} from './cards.js';
import {billOccurrences} from './bills.js';
import {shiftMonthKey} from './dates.js';
import {addDaysKey} from './reminders.js';

// ctx: {today, months (quantos meses à frente, além do atual), cards, transactions, bills, paidOk}. Devolve [{uid, date, title}].
export function dueDates(ctx){
  var cur = ctx.today.slice(0, 7), last = shiftMonthKey(cur, ctx.months), out = [], tx = ctx.transactions || [];
  (ctx.cards || []).forEach(function(c){
    invoiceKeys(tx, c).forEach(function(key){
      if (invoiceStatus(c, key, ctx.today, tx) === 'paga' || !(invoiceLeft(tx, c, key) > 0.004)) return;
      out.push({uid: 'invoice-' + c.id + '-' + key, date: invoiceDates(key, c).due, title: 'Vence: fatura ' + c.name});
    });
  });
  for (var key = cur; key <= last; key = shiftMonthKey(key, 1)) billOccurrences(ctx.bills || [], key, ctx.today, ctx.paidOk).forEach(function(o){
    // No cartão ou no vale não há o que pagar no dia: a fatura já está na lista.
    if (o.paid || o.skipped || ((o.b.paid || {})[key] || {}).skipped || /^(card:|vale)/.test(String(o.b.pay || ''))) return;
    out.push({uid: 'bill-' + o.b.id + '-' + key, date: o.date, title: 'Vence: ' + o.b.name});
  });
  return out.filter(function(x){ return x.date >= ctx.today && x.date.slice(0, 7) <= last; })
    .sort(function(a, b){ return a.date.localeCompare(b.date) || a.title.localeCompare(b.title); });
}

function escapeText(s){ return String(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n'); }
// O formato pede linhas de até 75 bytes: a continuação começa com um espaço.
function fold(line){
  var out = '', size = 0, enc = new TextEncoder();
  Array.from(line).forEach(function(ch){ var n = enc.encode(ch).length; if (size + n > 75){ out += '\r\n '; size = 1; } out += ch; size += n; });
  return out;
}
export function buildIcs(events, now){
  var stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''), lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Grana Leve//Vencimentos//PT-BR', 'CALSCALE:GREGORIAN'];
  function day(iso){ return iso.replace(/-/g, ''); }
  events.forEach(function(e){
    lines.push('BEGIN:VEVENT', 'UID:' + e.uid + '@grana-leve', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + day(e.date), 'DTEND;VALUE=DATE:' + day(addDaysKey(e.date, 1)),
      'SUMMARY:' + escapeText(e.title), 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escapeText(e.title), 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT');
  });
  return lines.concat('END:VCALENDAR').map(fold).join('\r\n') + '\r\n';
}
