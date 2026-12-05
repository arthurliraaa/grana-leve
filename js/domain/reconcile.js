/*
 * Conferir a fatura: compara o que o banco mostra com o que está no app, sem gravar nada.
 * Valores assinados em reais: compra é positiva, crédito/estorno é negativo.
 * bank: [{key, date, value, description, category}] · app: [{id, date, value, description, installment?: {n, total}}]
 * opts: {from, to (período da fatura, com folga), elsewhere: [{id, date, value, key}] (lançamentos das faturas vizinhas)}
 */
import {money, sumMoney, toCents} from './money.js';
import {descriptionKey} from './statement.js';

var NEAR = 5;   // o banco costuma lançar alguns dias depois da compra

function days(a, b){ return Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 86400000)); }
// Marca de parcela na descrição do banco: "PARC 03/10", "3/10", "Parcela 3 de 10".
export function parcelOf(text){
  var m = /(?:^|\s|\()(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*(?:\/|\sde\s)\s*(\d{1,2})(?=\s|\)|$)/i.exec(String(text || ''));
  if (!m) return null;
  var n = Number(m[1]), total = Number(m[2]);
  return total >= 2 && n >= 1 && n <= total ? {n: n, total: total} : null;
}
function sameParcel(b, a){ var p = parcelOf(b.description); return !!(p && a.installment && p.n === a.installment.n && p.total === a.installment.total); }
function firstWord(text){ return descriptionKey(text).split(' ')[0] || ''; }

export function reconcileInvoice(bank, app, opts){
  opts = opts || {};
  var left = bank.slice(), free = app.slice(), matched = [], differ = [];
  function inPeriod(b){ return !!parcelOf(b.description) || ((!opts.from || b.date >= opts.from) && (!opts.to || b.date <= opts.to)); }
  // Casa em rodadas, da certeza maior para a menor; cada lançamento do app cobre no máximo um do banco.
  function pass(list, fits, into){
    left.slice().forEach(function(b){
      var options = free.filter(function(a){ return fits(b, a); }).sort(function(x, y){ return days(b.date, x.date) - days(b.date, y.date); });
      if (!options.length) return;
      into.push({bank: b, app: options[0], daysApart: days(b.date, options[0].date)});
      free.splice(free.indexOf(options[0]), 1);
      left.splice(left.indexOf(b), 1);
    });
  }
  function sameValue(b, a){ return toCents(b.value) === toCents(a.value); }
  pass(left, function(b, a){ return sameValue(b, a) && b.date === a.date; }, matched);
  pass(left, function(b, a){ return sameValue(b, a) && days(b.date, a.date) <= NEAR; }, matched);
  pass(left, function(b, a){ return sameValue(b, a) && sameParcel(b, a); }, matched);
  pass(left, function(b, a){ return sameValue(b, a) && inPeriod(b); }, matched);
  // Mesma compra com outro valor: descrição parecida e data próxima (ou a mesma parcela).
  pass(left, function(b, a){
    var w = firstWord(b.description);
    return !!w && w === firstWord(a.description) && (b.value > 0) === (a.value > 0) && (days(b.date, a.date) <= NEAR || sameParcel(b, a));
  }, differ);
  var onlyBank = [], elsewhere = [], outside = [], other = (opts.elsewhere || []).slice();
  left.forEach(function(b){
    var i = other.findIndex(function(a){ return sameValue(b, a) && days(b.date, a.date) <= NEAR; });
    if (i >= 0){ elsewhere.push({bank: b, app: other[i]}); other.splice(i, 1); }
    else if (inPeriod(b)) onlyBank.push(b);
    else outside.push(b);
  });
  var bankTotal = sumMoney(matched.concat(differ).map(function(p){ return p.bank; }).concat(onlyBank), function(b){ return b.value; });
  var appTotal = sumMoney(app, function(a){ return a.value; });
  return {matched: matched, differ: differ, onlyBank: onlyBank, onlyApp: free, elsewhere: elsewhere, outside: outside,
    bankTotal: bankTotal, appTotal: appTotal, diff: money(bankTotal - appTotal)};
}

// Sem arquivo: o que pode explicar a diferença entre o total digitado do banco e o do app.
// Devolve {diff, suspects: ids (sozinhos explicam a sobra), repeated: ids (mesmo dia, valor e descrição)}.
export function explainDiff(bankTotal, appTotal, app){
  var diff = money(Number(bankTotal) - Number(appTotal)), seen = {}, repeated = [];
  app.forEach(function(a){
    var k = a.date + '|' + toCents(a.value) + '|' + descriptionKey(a.description);
    if (seen[k]){ if (repeated.indexOf(seen[k]) < 0) repeated.push(seen[k]); repeated.push(a.id); }
    else seen[k] = a.id;
  });
  var suspects = diff < 0 ? app.filter(function(a){ return toCents(a.value) === toCents(-diff); }).map(function(a){ return a.id; }) : [];
  return {diff: diff, suspects: suspects, repeated: repeated};
}
