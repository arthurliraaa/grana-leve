/*
 * Contas do mês (contrato em docs/CONTRATOS.md, "Resumo do mês"): o que falta pagar e já foi pago por
 * banco, os números do quadro "Neste mês" (total × meu) e a projeção do mês. Funções puras: a tela só
 * junta os dados e chama.
 */
import {money, sumMoney} from './money.js';
import {shiftMonthKey} from './dates.js';
import {myShare} from './transactions.js';
import * as Cards from './cards.js';
import {invoiceLeftMine, othersOwedBack, othersOwedList} from './invoice-split.js';

// O que sai do bolso no mês `cur`, por banco: o que já foi pago (débitos, Pix, faturas e adiantamentos
// que saíram da conta) e o que ainda falta (faturas em aberto que vencem até este mês, contas fixas e
// gastos agendados; fatura atrasada de mês anterior também conta, porque continua devida).
// Transferências entre contas não contam. Linha "Dinheiro" para o que não tem banco.
// bankGroups: [{acc|null, cards}]; accountMoves(acc): movimentos da conta; billOccurrences: contas
// fixas pendentes (as de outros meses são ignoradas).
export function monthPayments({tx, receivables, bankGroups, accountMoves, billOccurrences, cur, today}){
  var rows = [], parts = {invoices: 0, bills: 0, scheduled: 0}, mineParts = {invoices: 0, bills: 0, scheduled: 0};
  var pending = [], later = [];   // faturas ainda não pagas: as que se pagam até este mês e as dos meses seguintes
  var bills = billOccurrences.filter(function(o){ return o.key === cur; });
  // fn: o que somar de cada gasto agendado (o valor todo ou só a parte que é minha).
  function scheduled(match, fn){
    return sumMoney(tx.filter(function(t){ return t.type === 'expense' && !t.reversal && t.date > today && t.date.slice(0, 7) === cur && t.paymentMethod !== 'cartao' && match(t); }), fn || function(t){ return t.amount; });
  }
  bankGroups.forEach(function(g){
    var first = g.acc || g.cards[0], paid = 0, left = 0, leftMine = 0;
    if (g.acc){
      paid += -sumMoney(accountMoves(g.acc).filter(function(m){ return m.amount < 0 && m.kind !== 'Transferência' && m.kind !== 'Ajuste de saldo' && m.date.slice(0, 7) === cur; }), function(m){ return m.amount; });
      var sc = scheduled(function(t){ return t.accountId === g.acc.id; });
      var bl = sumMoney(bills.filter(function(o){ return o.b.pay === 'acc:' + g.acc.id; }), function(o){ return o.amount; });
      var scMine = scheduled(function(t){ return t.accountId === g.acc.id; }, myShare);
      parts.scheduled += sc; parts.bills += bl; left += sc + bl;
      mineParts.scheduled += scMine; mineParts.bills += bl; leftMine += scMine + bl;
    }
    g.cards.forEach(function(c){
      Cards.invoiceKeys(tx, c).forEach(function(key){
        var dueMonth = Cards.invoiceDates(key, c).due.slice(0, 7);
        if (dueMonth > cur){   // fatura de mês que ainda não chegou
          if (Cards.invoiceStatus(c, key, today, tx) !== 'paga') later.push({card: c, key: key});
          return;
        }
        var thisMonth = dueMonth === cur, pay = (c.invoicePayments || {})[key];
        // Pagamentos sem conta escolhida não aparecem no saldo: entram aqui.
        if (thisMonth && pay && !pay.accountId && Cards.invoiceStatus(c, key, today, tx) === 'paga') paid += Number(pay.amount) || 0;
        if (thisMonth) paid += sumMoney(Cards.invoiceAdvances(c, key).filter(function(x){ return !x.accountId; }), function(x){ return x.amount; });
        if (Cards.invoiceStatus(c, key, today, tx) !== 'paga'){
          var il = Cards.invoiceLeft(tx, c, key); parts.invoices += il; left += il;
          // A parte minha do que falta: o que já foi pago abate primeiro a minha parte (domain/invoice-split.js).
          var mineLeft = invoiceLeftMine(tx, c, key);
          pending.push({card: c, key: key});
          mineParts.invoices += mineLeft; leftMine += mineLeft;
        }
      });
    });
    if (paid > 0 || left > 0) rows.push({name: first.name, paid: money(paid), left: money(left), mine: money(leftMine), go: 'cartoes'});
  });
  var cashPaid = sumMoney(tx.filter(function(t){ return t.type === 'expense' && !t.reversal && t.paymentMethod === 'conta' && !t.accountId && t.date <= today && t.date.slice(0, 7) === cur && !t.outsideTotals; }), function(t){ return t.amount; });
  var cashSc = scheduled(function(t){ return !t.accountId; }), cashBills = sumMoney(bills.filter(function(o){ return o.b.pay === 'conta' || !o.b.pay; }), function(o){ return o.amount; });
  parts.scheduled += cashSc; parts.bills += cashBills;
  var cashScMine = scheduled(function(t){ return !t.accountId; }, myShare);
  mineParts.scheduled += cashScMine; mineParts.bills += cashBills;
  var cashLeft = cashSc + cashBills;
  if (cashPaid > 0 || cashLeft > 0) rows.push({name: 'Dinheiro', paid: money(cashPaid), left: money(cashLeft), mine: money(cashScMine + cashBills), go: 'lancamentos'});
  var invoicesOwed = othersOwedBack(tx, receivables, pending, later);
  return {rows: rows, paid: sumMoney(rows, function(r){ return r.paid; }), left: sumMoney(rows, function(r){ return r.left; }), leftMine: sumMoney(rows, function(r){ return r.mine; }),
    invoices: money(parts.invoices), invoicesMine: money(mineParts.invoices), bills: money(parts.bills), scheduled: money(parts.scheduled),
    // O que as outras pessoas ainda vão devolver do que falta pagar (faturas e gastos agendados).
    invoicesOwed: invoicesOwed, owedBack: money(invoicesOwed + parts.scheduled - mineParts.scheduled),
    // Quem vai devolver: por pessoa (faturas) e os gastos agendados fora do cartão, que têm parte de outras pessoas.
    owedList: othersOwedList(tx, receivables, pending, later).concat(parts.scheduled - mineParts.scheduled > 0.004 ? [{id: null, person: 'Gastos agendados (fora do cartão)', amount: money(parts.scheduled - mineParts.scheduled)}] : [])};
}

// Quadro "Neste mês" nas duas versões: o TOTAL (inclusive o que é de outras pessoas) e o MEU.
// figures: {t: totais do mês, expectedIncome, balanceDone, balanceEnd}; others: gasto de outras pessoas no mês.
export function monthSpend({figures, others, payments, hasAccounts, available}){
  var t = figures.t, mine = t.expenseDone, total = money(mine + others);
  var left = payments.left, owedBack = payments.owedBack;
  return {hasAcc: hasAccounts, avail: available, income: t.incomeDone, mine: mine, others: others, total: total,
    left: left, leftMine: payments.leftMine, leftOthers: money(left - payments.leftMine), owedBack: owedBack,
    saldoAll: hasAccounts ? money(available - left) : money(figures.balanceDone - others),
    // “Se te devolverem”: paga tudo e recebe o que as outras pessoas ainda devem destas contas (o que já devolveram está no saldo).
    saldoMine: hasAccounts ? money(available - left + owedBack) : figures.balanceDone,
    // Previsão do fim do mês: com contas, o que sobra depois de pagar mais o que ainda vai entrar (se tudo
    // já foi pago, é o que há nas contas); sem contas, a conta antiga (ganhos − gastos do mês).
    endAll: hasAccounts ? money(available - left + figures.expectedIncome) : figures.balanceEnd,
    endMine: hasAccounts ? money(available - left + owedBack + figures.expectedIncome) : figures.balanceEnd};
}

// Mês em que a conta fixa pesa: no cartão, o do vencimento da fatura em que ela cai (como o gasto já
// lançado); nas outras formas, o da própria data.
export function billMonthOf(o, cards){
  var pay = String((o.b && o.b.pay) || '');
  var card = pay.indexOf('card:') === 0 ? cards.filter(function(c){ return 'card:' + c.id === pay; })[0] : null;
  return (card ? Cards.invoiceDates(Cards.invoiceKeyFor(o.date, card), card).due : o.date).slice(0, 7);
}
// Contas fixas ainda não lançadas que pesam no mês `key`. billMonth(mês): ocorrências daquele mês.
// Uma conta no cartão pesa até dois meses depois da data; de meses anteriores só entra o que ainda vai cair.
export function projectionBills(key, billMonth, cards, today){
  var out = [];
  [-2, -1, 0].forEach(function(i){
    billMonth(shiftMonthKey(key, i)).forEach(function(o){
      if (o.paid || o.skipped || (i < 0 && o.date < today)) return;
      if (billMonthOf(o, cards) === key) out.push(o);
    });
  });
  return out;
}
// O que se espera do mês `key`: o registrado mais, daqui para frente, as contas fixas ainda não lançadas
// (billOccurrences, de projectionBills) e as previsões de entrada ainda não recebidas. Passado: só o registrado.
export function monthProjection({key, curKey, totals, billOccurrences, forecastOccurrences}){
  var ahead = key >= curKey;
  var bills = ahead ? billOccurrences : [];
  var fcs = ahead ? forecastOccurrences.filter(function(o){ return o.received === undefined; }) : [];
  var expExtra = sumMoney(bills, function(o){ return o.amount; }), incExtra = sumMoney(fcs, function(o){ return o.f.amount; });
  return {key: key, inc: money(totals.income + incExtra), exp: money(totals.expense + expExtra), incReg: totals.income, expReg: totals.expense,
    incExtra: incExtra, expExtra: expExtra, bills: bills, future: key > curKey, forecast: key > curKey || expExtra > 0 || incExtra > 0};
}
