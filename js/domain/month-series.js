/*
 * O mês dia a dia, para o gráfico do Início: quanto já tinha saído até cada dia e o saldo das contas, com o que ainda
 * vai cair até o fim do mês. Funções puras. O mês de cada gasto é o de transactions.js (no cartão, o da fatura).
 */
import {money} from './money.js';
import {daysInMonth} from './dates.js';
import {isPersonal, myShare, othersShare, txForMonth} from './transactions.js';

function daysOf(key){ var p = key.split('-'); return daysInMonth(Number(p[0]), Number(p[1]) - 1); }
function dayOf(date, key){ return date.slice(0, 7) < key ? 1 : date.slice(0, 7) > key ? daysOf(key) : Number(date.slice(8, 10)); }
// Quanto o lançamento pesa nos gastos do mês: só a minha parte (mine) ou tudo o que saiu. “Não vai devolver” não é dinheiro
// novo: a parte já estava no que outras pessoas pagaram (mesma regra de monthOthers).
export function spendWeight(t, mine){
  if (t.type !== 'expense') return 0;
  var own = isPersonal(t) ? myShare(t) : 0;
  return mine ? own : own + othersShare(t) - (t.writeOff && !t.reversal ? Number(t.amount) || 0 : 0);
}
function monthExpenses(list, key, today){ return txForMonth(list, key).filter(function(t){ return t.type === 'expense' && t.date <= today; }); }

// Gasto acumulado: values[0] é o dia 1. No mês atual vai até hoje; nos passados, até o último dia. Compra no cartão feita
// antes do mês, com a fatura nele, entra no dia 1.
export function spendSeries(list, key, today, mine){
  var days = daysOf(key), cur = today.slice(0, 7), upTo = key > cur ? 0 : key === cur ? Number(today.slice(8, 10)) : days, byDay = [], values = [], acc = 0;
  monthExpenses(list, key, today).forEach(function(t){ var d = dayOf(t.date, key); byDay[d] = (byDay[d] || 0) + spendWeight(t, mine); });
  for (var d = 1; d <= upTo; d++){ acc = money(acc + (byDay[d] || 0)); values.push(acc); }
  return {days: days, values: values};
}
// Gastos do mês por categoria até hoje, na mesma soma de spendSeries: {categoria: valor}, só as maiores que zero.
export function spentByCategory(list, key, today, mine){
  var out = {};
  monthExpenses(list, key, today).forEach(function(t){ out[t.category] = money((out[t.category] || 0) + spendWeight(t, mine)); });
  Object.keys(out).forEach(function(c){ if (!(out[c] > 0.004)) delete out[c]; });
  return out;
}
// Diferença entre os dois meses no mesmo dia (positivo: este mês está gastando mais). null quando não há com o que comparar.
export function sameDayGap(cur, prev){
  if (!cur.values.length || !prev.values.length) return null;
  return money(cur.values[cur.values.length - 1] - prev.values[Math.min(cur.values.length, prev.values.length) - 1]);
}

// Saldo das contas dia a dia. moves: [{date, amount}] de todas as contas; balance: o saldo de hoje; ahead: o que ainda vai
// cair no mês [{date|null, amount}] (sem data, ou com a data já passada, cai amanhã); end: o saldo previsto para o fim do mês;
// since: dia em que a primeira conta foi cadastrada (antes dele não há saldo para mostrar).
// Devolve {days, from (primeiro dia de past), past: até hoje, next: de hoje ao último dia}.
export function balanceSeries({moves, balance, key, today, ahead, end, since}){
  var days = daysOf(key), now = Number(today.slice(8, 10)), byDay = [], from = since && since.slice(0, 7) === key ? Math.min(now, dayOf(since, key)) : 1, past = [], next = [money(balance)], v = balance;
  moves.forEach(function(m){ if (m.date.slice(0, 7) === key && m.date <= today){ var d = Number(m.date.slice(8, 10)); byDay[d] = (byDay[d] || 0) + m.amount; } });
  for (var d = now; d >= from; d--){ past.unshift(money(v)); v -= byDay[d] || 0; }
  var plan = [];
  ahead.forEach(function(x){ var at = Math.min(days, x.date && x.date > today ? dayOf(x.date, key) : now + 1); plan[at] = (plan[at] || 0) + x.amount; });
  v = balance;
  for (d = now + 1; d <= days; d++){ v += plan[d] || 0; next.push(money(v)); }
  // O ponto final é o mesmo número que a tela mostra como previsto para o fim do mês.
  if (next.length > 1 && typeof end === 'number') next[next.length - 1] = money(end);
  return {days: days, from: from, past: past, next: next};
}
