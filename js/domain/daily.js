/*
 * “Quanto posso gastar por dia”: o que há nas contas menos o que precisa ser pago antes do próximo salário, dividido
 * pelos dias que faltam. O dia do salário fica de fora (nele o dinheiro novo já entrou).
 */
import {money, sumMoney, toCents, fromCents} from './money.js';

export function daysUntil(today, until){
  var a = today.split('-'), b = until.split('-');
  var n = Math.round((Date.UTC(+b[0], +b[1] - 1, +b[2]) - Date.UTC(+a[0], +a[1] - 1, +a[2])) / 86400000);
  return Math.max(1, n);
}
// Arredonda para baixo, no centavo: sugerir um centavo a mais faria faltar no fim.
function perDay(free, days){ return free > 0 ? fromCents(Math.floor(toCents(free) / days)) : 0; }

// o: {today, until, available, due: [{name, date, amount}], owed (o que as outras pessoas devolvem do que está em due)}
// Os itens de due com data a partir de until ficam de fora (quem os paga é o salário novo).
export function dailyAllowance(o){
  var due = (o.due || []).filter(function(d){ return d.date < o.until && d.amount > 0; }).sort(function(a, b){ return a.date.localeCompare(b.date); });
  var days = daysUntil(o.today, o.until), total = sumMoney(due, function(d){ return d.amount; });
  var owed = money(Math.max(0, Number(o.owed) || 0));
  var free = money(Number(o.available || 0) - total), freeBack = money(free + owed);
  var biggest = due.slice().sort(function(a, b){ return b.amount - a.amount; })[0] || null;
  return {days: days, until: o.until, available: money(o.available), due: due, total: total, owed: owed,
    free: free, freeBack: freeBack, perDay: perDay(free, days), perDayBack: perDay(freeBack, days), biggest: biggest};
}
