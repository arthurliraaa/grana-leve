/*
 * Hábitos: o resumo da semana em uma frase e os gastos que se repetem (para lançar de novo com um toque).
 * Funções puras. Só entra o gasto do dia a dia: conta fixa e parcela de compra antiga ficam de fora, porque não dizem
 * nada sobre o que a pessoa fez nesta semana. Contrato em docs/CONTRATOS.md.
 */
import {money, toCents} from './money.js';
import {parseDate, toDateKey} from './dates.js';
import {spendWeight} from './month-series.js';

function shiftDay(iso, n){ var d = parseDate(iso); d.setDate(d.getDate() + n); return toDateKey(d); }
function mondayOf(iso){ return shiftDay(iso, -((parseDate(iso).getDay() + 6) % 7)); }
function daily(t){ return t.type === 'expense' && !t.billId && !(t.installment && Number(t.installment.n) > 1); }

// {mode: 'now' | 'last', from, to, total, mine, prev, gap, top: {category, value}} ou null quando não houve gasto.
// 'now': de segunda até hoje, contra os mesmos dias da semana passada. Na segunda-feira ainda não há semana para contar:
// 'last' fala da que terminou ontem, contra a anterior. gap = total − prev (positivo: gastou mais).
export function weekSummary(list, today){
  var monday = mondayOf(today), last = monday === today;
  var from = last ? shiftDay(monday, -7) : monday, to = last ? shiftDay(monday, -1) : today;
  function pick(a, b){ return list.filter(function(t){ return daily(t) && t.date >= a && t.date <= b; }); }
  function total(l, mine){ return money(l.reduce(function(s, t){ return s + spendWeight(t, mine); }, 0)); }
  var now = pick(from, to), all = total(now), prev = total(pick(shiftDay(from, -7), shiftDay(to, -7))), byCat = {}, top = null;
  if (!(all > 0)) return null;
  now.forEach(function(t){ byCat[t.category] = money((byCat[t.category] || 0) + spendWeight(t)); });
  Object.keys(byCat).forEach(function(c){ if (byCat[c] > (top ? top.value : 0)) top = {category: c, value: byCat[c]}; });
  return {mode: last ? 'last' : 'now', from: from, to: to, total: all, mine: total(now, true), prev: prev, gap: money(all - prev), top: top};
}

var DAYS = 90, MAX = 3;
function plain(text){ return String(text || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function repeatable(t){
  return t.type === 'expense' && Number(t.amount) > 0 && !t.billId && !t.installment && !t.reversal && !t.split && !t.forOther && !t.writeOff && !t.outsideTotals;
}
// Gastos que se repetiram nos últimos 90 dias: [{description, category, amount, count, last}], do mais comum ao menos.
// Mesma descrição (sem ligar para acento e maiúscula); sem descrição, mesma categoria e mesmo valor. Vale o lançamento mais recente.
export function frequentEntries(list, today){
  var since = shiftDay(today, -DAYS), groups = {};
  list.forEach(function(t){
    if (!repeatable(t) || t.date < since || t.date > today) return;
    var name = plain(t.description), key = name ? 'd:' + name : 'c:' + t.category + ':' + toCents(t.amount), g = groups[key];
    if (!g) g = groups[key] = {count: 0, last: t};
    g.count++;
    if (t.date > g.last.date || (t.date === g.last.date && (t.createdAt || 0) >= (g.last.createdAt || 0))) g.last = t;
  });
  return Object.keys(groups).map(function(k){ return groups[k]; }).filter(function(g){ return g.count > 1; })
    .sort(function(a, b){ return b.count - a.count || b.last.date.localeCompare(a.last.date); }).slice(0, MAX)
    .map(function(g){ return {description: String(g.last.description || '').trim(), category: g.last.category, amount: money(g.last.amount), count: g.count, last: g.last}; });
}
