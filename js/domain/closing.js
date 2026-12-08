/*
 * Fechamento do mês: o que aconteceu num mês que acabou, comparado com o anterior. Só contas sobre o que já está lançado.
 * Valores são “seus” (a parte de outras pessoas vem à parte). Regras em docs/regras-financeiras.md.
 */
import * as Tx from './transactions.js';
import {money} from './money.js';

// list: lançamentos; key e prevKey: 'AAAA-MM'; today: 'AAAA-MM-DD'.
export function monthClosing(list, key, prevKey, today){
  var t = Tx.monthTotals(list, key, today), p = Tx.monthTotals(list, prevKey, today);
  var cats = Tx.expenseCategoryTotals(list, key), prevCats = Tx.expenseCategoryTotals(list, prevKey);
  var top = Object.keys(cats).map(function(id){
    return {id: id, amount: cats[id], prev: prevCats[id] || 0, delta: money(cats[id] - (prevCats[id] || 0))};
  }).filter(function(c){ return c.amount > 0; }).sort(function(a, b){ return b.amount - a.amount; }).slice(0, 5);
  var biggest = null;
  Tx.txForMonth(list, key).forEach(function(x){
    if (x.type !== 'expense' || !Tx.isPersonal(x) || x.reversal) return;
    var v = Tx.myShare(x);
    if (!biggest || v > biggest.amount) biggest = {id: x.id, description: x.description || '', category: x.category, amount: money(v), date: x.date};
  });
  var count = Tx.txForMonth(list, key).filter(function(x){ return (x.type === 'expense' || x.type === 'income') && !x.reversal; }).length;
  var income = t.income, expense = t.expense;
  return {key: key, prevKey: prevKey, count: count, income: income, expense: expense, balance: money(income - expense),
    others: Tx.monthOthers(list, key, today), prev: {income: p.income, expense: p.expense, balance: money(p.income - p.expense), others: Tx.monthOthers(list, prevKey, today)},
    top: top, biggest: biggest,
    // Quanto do que entrou ficou (só com ganho lançado).
    keptPct: income > 0 ? Math.round((income - expense) / income * 100) : null,
    expenseDeltaPct: p.expense > 0 ? Math.round((expense - p.expense) / p.expense * 100) : null};
}
