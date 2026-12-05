/*
 * Conferir a fatura: compara o que o banco mostra com o que está no app, sem gravar nada.
 * Valores assinados em reais: compra é positiva, crédito/estorno é negativo.
 * bank: [{key, date, value, description, category}] · app: [{id, date, value, description, installment?: {n, total}}]
 * opts: {from, to (período da fatura, com folga), elsewhere: [{id, date, value, key}] (lançamentos das faturas vizinhas),
 *        advances: [{amount}] (pagamentos adiantados registrados nesta fatura)}
 */
import {money, sumMoney, toCents} from './money.js';
import {descriptionKey, parcelOf} from './statement.js';
export {parcelOf};

var NEAR = 5;   // o banco costuma lançar alguns dias depois da compra

function days(a, b){ return Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 86400000)); }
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
  // Parcelas com número diferente não são a mesma cobrança, ainda que o valor e o dia batam.
  function sameValue(b, a){
    var p = parcelOf(b.description);
    return toCents(b.value) === toCents(a.value) && !(p && a.installment && (p.n !== a.installment.n || p.total !== a.installment.total));
  }
  pass(left, function(b, a){ return sameValue(b, a) && sameParcel(b, a); }, matched);
  pass(left, function(b, a){ return sameValue(b, a) && b.date === a.date; }, matched);
  pass(left, function(b, a){ return sameValue(b, a) && days(b.date, a.date) <= NEAR; }, matched);
  pass(left, function(b, a){ return sameValue(b, a) && inPeriod(b) && !parcelOf(b.description); }, matched);
  // Mesma compra com outro valor: descrição parecida e data próxima (ou a mesma parcela).
  pass(left, function(b, a){
    var w = firstWord(b.description);
    return !!w && w === firstWord(a.description) && (b.value > 0) === (a.value > 0) && (days(b.date, a.date) <= NEAR || sameParcel(b, a));
  }, differ);
  var onlyBank = [], elsewhere = [], outside = [], advanced = [], other = (opts.elsewhere || []).slice(), advances = (opts.advances || []).slice();
  left.forEach(function(b){
    // Crédito do banco com o valor de um pagamento adiantado que a pessoa registrou: é o mesmo dinheiro (o “valor antecipado”).
    var adv = b.value < 0 ? advances.findIndex(function(x){ return toCents(x.amount) === toCents(-b.value); }) : -1;
    if (adv >= 0){ advanced.push({bank: b, advance: advances[adv]}); advances.splice(adv, 1); return; }
    var i = other.findIndex(function(a){ return sameValue(b, a) && (sameParcel(b, a) || days(b.date, a.date) <= NEAR); });
    if (i >= 0){ elsewhere.push({bank: b, app: other[i]}); other.splice(i, 1); }
    else if (inPeriod(b)) onlyBank.push(b);
    else outside.push(b);
  });
  // O que o banco cobrou nesta fatura (mesmo o que o app tem em outra) entra no total do banco.
  var bankTotal = sumMoney(matched.concat(differ, elsewhere, advanced).map(function(p){ return p.bank; }).concat(onlyBank), function(b){ return b.value; });
  var appTotal = money(sumMoney(app, function(a){ return a.value; }) - sumMoney(advanced, function(p){ return p.advance.amount; }));
  return {matched: matched, differ: differ, onlyBank: onlyBank, onlyApp: free, elsewhere: elsewhere, outside: outside, advanced: advanced,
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
