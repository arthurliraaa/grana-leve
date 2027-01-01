/*
 * Início, dados: números do mês, o que falta pagar, faturas, crédito × débito e projeções.
 * Sem HTML: só calcula (a tela fica em home-tab.js e dash-charts.js).
 */
import {debtLeft, debtInstallments} from '../domain/debts.js';
import {bankGroups} from './accounts-tab.js';
import {todayKey, monthKeyOf, monthBounds, shiftMonthKey} from '../domain/dates.js';
import {money, sumMoney, fmtMoney} from '../domain/money.js';
import {sum} from '../domain/util.js';
import {myShare, othersShare} from '../domain/transactions.js';
import * as Cards from '../domain/cards.js';
import * as Budgets from '../domain/budgets.js';
import {recvInstallInfo, recvNextAmount, recvRemaining} from '../domain/receivables.js';
import {invoiceLeftMine, othersOwedBack} from '../domain/invoice-split.js';
import * as MonthSummary from '../domain/month-summary.js';
import {dailyAllowance} from '../domain/daily.js';
import * as Series from '../domain/month-series.js';
import {duplicateSalaryForecasts} from '../domain/forecasts.js';
import {urgencyOf} from '../domain/urgency.js';
import {billMonth, pendingBills} from './bills.js';
import {State, URGENCY_RANK, accountMoves, expenseCategoryTotals, forecastOccurrences, installmentGroups, monthOthers, monthTotals, totalAccountsBalance} from './state.js';

/* ---------- Painel ---------- */
// O painel separa o que já aconteceu (data até hoje) do que ainda vai acontecer no mês,
// e o que existe agora (contas, faturas, metas, dívidas, a receber). Regras em docs/regras-financeiras.md.
export function dashboardFigures(){
  var cur = monthBounds(0), today = todayKey();
  var t = monthTotals(cur.key);
  // Só o que ainda está por vir (a data não passou) entra em “ainda vai entrar”. Previsão que já devia ter caído e não foi confirmada
  // não é somada (daria a falsa impressão de dinheiro a caminho): ela aparece à parte, para a pessoa dizer se já caiu.
  var pendingForecast = sumMoney(forecastOccurrences(cur.key).filter(function(o){ return o.received === undefined && o.date > todayKey(); }), function(o){ return o.f.amount; });
  var expectedIncome = money(pendingForecast + t.incomeScheduled);
  var balanceDone = money(t.incomeDone - t.expenseDone);
  return {
    t: t, expectedIncome: expectedIncome, balanceDone: balanceDone,
    billsPending: sumMoney(pendingBills().filter(function(o){ return o.key === cur.key; }), function(o){ return o.amount; }),
    balanceEnd: money(balanceDone + expectedIncome - t.expenseScheduled - sumMoney(pendingBills().filter(function(o){ return o.key === cur.key; }), function(o){ return o.amount; })),
    invoices: Cards.invoicesSummary(State.transactions, State.cards, today),
    savedInGoals: sumMoney(State.goals.filter(function(g){ return !g.deletedAt; }), function(g){ return g.currentAmount; }),
    debtRemaining: money(sumMoney(State.debts, debtLeft)),
    installRemaining: money(sumMoney(installmentGroups(), function(g){ return g.remaining; })),
    toReceive: sumMoney(State.receivables, recvRemaining)
  };
}
// O que ainda está previsto neste mês: [{name, amount, date, late, id, salary, dup}], pela data. late: a data já passou e a previsão não
// foi confirmada (não entra nas somas; a tela pergunta se já caiu).
export function pendingIncomeList(){
  var cur = monthBounds(0).key, today = todayKey(), dups = duplicateSalaryForecasts(State.forecasts).map(function(f){ return f.id; });
  var list = forecastOccurrences(cur).filter(function(o){ return o.received === undefined; }).map(function(o){
    return {name: o.f.description || 'Ganho previsto', amount: o.f.amount, date: o.date, late: o.date <= today, id: o.f.id, salary: !!(o.f.salary && o.f.salary.rule), dup: dups.indexOf(o.f.id) >= 0};
  });
  State.transactions.forEach(function(t){
    if (t.type === 'income' && !t.refund && t.date > today && t.date.slice(0, 7) === cur) list.push({name: t.description || 'Ganho agendado', amount: Number(t.amount) || 0, date: t.date, late: false, id: '', salary: false});
  });
  return list.filter(function(x){ return x.amount > 0; }).sort(function(a, b){ return a.date.localeCompare(b.date); });
}
// Os números do mês nas duas versões: o TOTAL (tudo o que saiu, inclusive o que é de outras pessoas e
// elas vão devolver) e o que é REALMENTE MEU. Mesma regra em todas as telas.
export function spendFigures(){
  var f = dashboardFigures(), mp = monthPayments(), hasAcc = State.accounts.length > 0;
  var sp = MonthSummary.monthSpend({figures: f, others: monthOthers(monthBounds(0).key, true), payments: mp, hasAccounts: hasAcc, available: hasAcc ? totalAccountsBalance() : 0});
  return Object.assign({f: f, mp: mp}, sp);
}

/* ---------- Início: 3 cartões de resumo, cada um com + para os detalhes ---------- */
// O que vem para pagar: faturas (vencidas primeiro) e dívidas abertas, pela urgência e pela data.
export function upcomingCommitments(){
  var today = todayKey(), out = [];
  var inv = Cards.invoicesSummary(State.transactions, State.cards, today);
  inv.toPay.concat(inv.open).forEach(function(i){
    if (!(i.left > 0)) return;
    // A fatura vem inteira (com a parte de outras pessoas); a nota diz quanto dela é sua.
    var mine = invoiceLeftMine(State.transactions, i.card, i.key);
    var notes = [];
    if (i.status === 'aberta') notes.push('fatura aberta');
    if (i.paid > 0) notes.push('falta, de ' + fmtMoney(i.total));
    if (mine < i.left - 0.004) notes.push('seu: ' + fmtMoney(mine));
    out.push({title: 'Fatura ' + i.card.name, amount: i.left, date: i.due, late: i.status === 'vencida' || i.due < today,
      urgency: i.status === 'vencida' ? 'alta' : 'media', note: notes.join(' · '), go: 'cartoes', kind: 'invoice', card: i.card, key: i.key});
  });
  pendingBills().forEach(function(o){
    out.push({title: o.b.name, amount: o.amount, date: o.date, late: o.status === 'atrasada', urgency: o.status === 'atrasada' ? 'alta' : o.status === 'logo' ? 'media' : 'baixa',
      note: 'conta fixa', go: 'fixas', kind: 'bill', id: o.b.id, key: o.key, category: o.b.category});
  });
  State.debts.forEach(function(d){
    var left = debtLeft(d);
    if (left <= 0) return;
    var p = debtParcels(d);
    out.push({title: d.name + (d.creditor ? ' · ' + d.creditor : ''), amount: p ? Math.min(Number(d.monthlyPayment), left) : left, date: null, late: false,
      urgency: urgencyOf(d), note: p ? 'parcela ' + (p.done + 1) + ' de ' + p.total : 'falta pagar', go: 'dividas', kind: 'debt', id: d.id});
  });
  return out.sort(function(a, b){
    return (b.late - a.late) || (URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency]) || String(a.date || '9999').localeCompare(String(b.date || '9999'));
  });
}
// O que sai do bolso neste mês, por banco (regra em domain/month-summary.js).
export function monthPayments(){
  return MonthSummary.monthPayments({tx: State.transactions, receivables: State.receivables, bankGroups: bankGroups(), accountMoves: accountMoves,
    billOccurrences: pendingBills(), cur: monthBounds(0).key, today: todayKey()});
}
// “Quanto posso gastar por dia”: o que há nas contas menos o que vence antes do próximo salário (sem salário informado,
// até o fim do mês). Vence antes: faturas ainda não pagas (inclusive atrasadas), contas fixas que faltam (no cartão, só se a
// fatura delas vencer antes) e gastos agendados fora do cartão. Dívidas sem data, vales e ganhos que ainda vão entrar não contam.
// null quando não há contas (sem saber quanto há, não dá para sugerir).
export function dailyFigures(){
  if (!State.accounts.length) return null;
  var cur = monthBounds(0).key, today = todayKey(), salary = null;
  [0, 1, 2].forEach(function(i){
    forecastOccurrences(shiftMonthKey(cur, i)).forEach(function(o){
      if (o.f.category === 'salario' && o.received === undefined && o.date > today && (!salary || o.date < salary)) salary = o.date;
    });
  });
  var until = salary || shiftMonthKey(cur, 1) + '-01', due = [], pending = [], later = [];
  State.cards.forEach(function(c){
    Cards.invoiceKeys(State.transactions, c).forEach(function(key){
      if (Cards.invoiceStatus(c, key, today, State.transactions) === 'paga') return;
      var left = Cards.invoiceLeft(State.transactions, c, key), date = Cards.invoiceDates(key, c).due;
      if (!(left > 0)) return;
      if (date >= until){ later.push({card: c, key: key}); return; }
      pending.push({card: c, key: key});
      due.push({name: 'Fatura ' + c.name, date: date, amount: left});
    });
  });
  for (var key = shiftMonthKey(cur, -1); key <= until.slice(0, 7); key = shiftMonthKey(key, 1)){
    billMonth(key).forEach(function(o){
      if (o.paid || o.skipped) return;
      var pay = String(o.b.pay || ''), date = o.date;
      if (pay.indexOf('card:') === 0){
        var card = State.cards.filter(function(c){ return 'card:' + c.id === pay; })[0];
        if (card) date = Cards.invoiceDates(Cards.invoiceKeyFor(o.date, card), card).due;
      } else if (pay.indexOf('vale') === 0) return;
      due.push({name: o.b.name, date: date, amount: o.amount});
    });
  }
  var scheduledOthers = 0;
  State.transactions.forEach(function(t){
    if (t.type !== 'expense' || t.reversal || t.paymentMethod !== 'conta' || !(t.date > today && t.date < until)) return;
    due.push({name: t.description || 'Gasto agendado', date: t.date, amount: Number(t.amount) || 0});
    scheduledOthers += othersShare(t);
  });
  var incoming = 0;   // o que ainda deve entrar antes do salário (não é somado: só avisado)
  [0, 1, 2].forEach(function(i){
    forecastOccurrences(shiftMonthKey(cur, i)).forEach(function(o){ if (o.received === undefined && o.date > today && o.date < until) incoming += Number(o.f.amount) || 0; });
  });
  var owed = money(othersOwedBack(State.transactions, State.receivables, pending, later) + scheduledOthers);
  var r = dailyAllowance({today: today, until: until, available: totalAccountsBalance(), due: due, owed: owed});
  return Object.assign(r, {hasSalary: !!salary, incoming: money(incoming)});
}
// Gastos do mês dia a dia, deste mês e do passado, e a diferença no mesmo dia (null sem mês passado para comparar).
export function spendLines(){
  var cur = monthBounds(0).key, prev = shiftMonthKey(cur, -1), today = todayKey();
  var now = Series.spendSeries(State.transactions, cur, today), before = Series.spendSeries(State.transactions, prev, today);
  return {now: now, before: before, gap: before.values.length && before.values[before.values.length - 1] > 0 ? Series.sameDayGap(now, before) : null};
}
// Gastos do mês por categoria até hoje (a mesma soma de “Gastos do mês”): {categoria: valor}.
export function spentCats(mine){ return Series.spentByCategory(State.transactions, monthBounds(0).key, todayKey(), mine); }
// Saldo das contas dia a dia até hoje e, daí até o fim do mês, com o que ainda vai sair (faturas, contas fixas e gastos
// agendados) e entrar (previsões): termina no “previsto para o fim do mês” de spendFigures(). null sem contas.
export function balanceLine(){
  if (!State.accounts.length) return null;
  var cur = monthBounds(0).key, today = todayKey(), ahead = [], moves = [];
  State.accounts.forEach(function(a){ accountMoves(a).forEach(function(m){ if (m.kind !== 'Transferência') moves.push({date: m.date, amount: m.amount}); }); });
  State.cards.forEach(function(c){
    Cards.invoiceKeys(State.transactions, c).forEach(function(key){
      var due = Cards.invoiceDates(key, c).due;
      if (due.slice(0, 7) > cur || Cards.invoiceStatus(c, key, today, State.transactions) === 'paga') return;
      ahead.push({date: due, amount: -Cards.invoiceLeft(State.transactions, c, key)});
    });
  });
  pendingBills().forEach(function(o){ var pay = String(o.b.pay || ''); if (o.key === cur && pay.indexOf('card:') && pay.indexOf('vale')) ahead.push({date: o.date, amount: -o.amount}); });
  State.transactions.forEach(function(t){
    if (t.date <= today || t.date.slice(0, 7) !== cur || t.reversal) return;
    if (t.type === 'income' && !t.refund) ahead.push({date: t.date, amount: Number(t.amount) || 0});
    else if (t.type === 'expense' && t.paymentMethod !== 'cartao') ahead.push({date: t.date, amount: -(Number(t.amount) || 0)});
  });
  forecastOccurrences(cur).forEach(function(o){ if (o.received === undefined && o.date > today) ahead.push({date: o.date, amount: o.f.amount}); });
  var since = State.accounts.map(function(a){ return String(a.baseDate || cur + '-01'); }).sort()[0];
  return Series.balanceSeries({moves: moves, balance: totalAccountsBalance(), key: cur, today: today, ahead: ahead, end: spendFigures().endAll, since: since});
}
// Faturas que vencem no mês seguinte (o que falta pagar delas) e a parte que é minha. Para ver, em
// "Contas e cartões", como o mês que vem começa.
export function nextMonthInvoices(){
  var next = shiftMonthKey(monthBounds(0).key, 1), all = 0, mine = 0, list = [], later = [];
  State.cards.forEach(function(c){
    Cards.invoiceKeys(State.transactions, c).forEach(function(key){
      var dueMonth = Cards.invoiceDates(key, c).due.slice(0, 7);
      if (dueMonth < next) return;
      var il = Cards.invoiceLeft(State.transactions, c, key);
      if (!(il > 0)) return;
      if (dueMonth > next){ later.push({card: c, key: key}); return; }
      var mn = invoiceLeftMine(State.transactions, c, key);
      all += il; mine += mn; list.push({card: c, key: key, left: il, mine: mn});
    });
  });
  // Contas fixas do mês que vem que ainda vão cair (ainda não lançadas) e ganhos previstos.
  var fixed = billMonth(next).filter(function(o){ return !o.paid && !o.skipped; });
  var income = forecastOccurrences(next).filter(function(o){ return o.received === undefined; });
  return {key: next, total: money(all), mine: money(mine), owed: othersOwedBack(State.transactions, State.receivables, list, later), list: list,
    fixedTotal: money(sum(fixed, function(o){ return o.amount; })), fixed: fixed.map(function(o){ return {name: o.b.name, amount: o.amount}; }),
    incomeTotal: money(sum(income, function(o){ return o.f.amount; }))};
}
// Dívida com parcela mensal: quantas parcelas no total e quantas já foram pagas (estimado pelo valor).
function debtParcels(d){
  var inst = debtInstallments(d);
  return inst && inst.total > 1 ? {total: inst.total, done: Math.max(0, inst.total - inst.left), left: inst.left} : null;
}
// Tudo o que está sendo pago ou recebido em parcelas, com quantas foram e quantas faltam.
export function installmentProgress(){
  var out = [];
  installmentGroups().forEach(function(g){
    if (!g.future.length) return;
    // Compra para outra pessoa (pago por) ou dividida: a parcela também é de terceiros.
    var t0 = g.items[0], people = t0.forOther ? [t0.forOther.person] : t0.split ? t0.split.people.map(function(x){ return x.person; }) : [];
    out.push({kind: 'pagar', title: g.name, where: (g.card ? 'Cartão ' + g.card.name : 'Cartão') + (t0.forOther ? ' · para ' + t0.forOther.person : t0.split ? ' · dividida com ' + people.join(', ') : ''),
      total: g.total, done: g.done, left: g.future.length, leftAmount: g.remaining, per: g.perInstallment, go: 'cartoes', people: people.filter(Boolean)});
  });
  State.debts.forEach(function(d){
    var p = debtParcels(d), left = debtLeft(d);
    if (!p || !(left > 0)) return;
    out.push({kind: 'pagar', title: d.name, where: d.creditor ? 'Você deve a ' + d.creditor : 'Dívida', total: p.total, done: p.done, left: p.left, leftAmount: left, per: Number(d.monthlyPayment), go: 'dividas',
      people: d.creditor ? [d.creditor] : []});
  });
  State.receivables.forEach(function(r){
    var info = recvInstallInfo(r), left = recvRemaining(r);
    if (!info || !(left > 0) || r.forgiven) return;
    out.push({kind: 'receber', title: r.description || r.person, where: r.person + ' te paga', total: info.n, done: info.paid, left: info.n - info.paid, leftAmount: left, per: recvNextAmount(r), go: 'receber',
      people: [r.person]});
  });
  return out.sort(function(a, b){ return (a.kind === 'receber') - (b.kind === 'receber') || a.left - b.left; });
}
export function plannedTotal(key){
  var plan = Budgets.budgetsFor(State.budgetBase, State.budgetMonths, key);
  return sumMoney(Object.keys(plan), function(cat){ return plan[cat]; });
}

// Faturas que vencem no mês escolhido, uma por cartão, separadas em "minha parte" e "outras pessoas"
// (pago por alguém que vai devolver + a parte dos outros nas divididas). Parcelas acertadas antes do
// cadastro não entram. As vencidas e ainda não pagas (de qualquer mês) vêm à parte.
export function invoiceSplitData(offset){
  var today = todayKey(), mk = monthBounds(offset || 0).key, rows = [];
  State.cards.forEach(function(c){
    var key = null;
    [-2, -1, 0, 1].forEach(function(d){
      var kk = shiftMonthKey(mk, d);
      if (!key && monthKeyOf(Cards.invoiceDates(kk, c).due) === mk) key = kk;
    });
    if (!key) return;
    var items = Cards.invoiceItems(State.transactions, c, key).filter(function(t){ return !(t.installment && t.installment.settled); });
    // Saldo de fatura anterior paga em parte é dívida sua.
    var mine = money(sum(items, myShare) + Cards.carryTotal(c, key)), others = money(sum(items, othersShare));
    if (!(mine + others)) return;
    rows.push({card: c, key: key, label: Cards.invoiceLabel(key, c), due: Cards.invoiceDates(key, c).due, status: Cards.invoiceStatus(c, key, today, State.transactions),
      mine: mine, others: others, total: money(mine + others)});
  });
  var late = [];
  State.cards.forEach(function(c){
    Cards.invoiceKeys(State.transactions, c).forEach(function(kk){
      var v = Cards.invoiceDueTotal(State.transactions, c, kk);
      if (v > 0 && Cards.invoiceStatus(c, kk, today, State.transactions) === 'vencida') late.push(v);
    });
  });
  return {rows: rows, late: {count: late.length, total: money(sum(late, function(v){ return v; }))}};
}
export function pctOf(v, t){ return t > 0 ? Math.round(100 * v / t) : 0; }
export function monthName(offset){ return monthBounds(offset || 0).label.split(' de ')[0].toLowerCase(); }
// Crédito × débito por banco no mês escolhido: o que saiu no cartão (pela data da compra) e da conta
// (Pix/débito). Conta e cartão do mesmo banco ficam juntos (bankGroups). Dinheiro e vale vão à parte.
// No mês atual conta só até hoje; nos futuros entra o que já está agendado (parcelas, por exemplo).
export function creditDebitData(offset){
  var key = monthBounds(offset || 0).key, today = todayKey(), upToToday = !offset;
  var tx = State.transactions.filter(function(t){ return t.type === 'expense' && monthKeyOf(t.date) === key && (!upToToday || t.date <= today); });
  var usedAcc = {}, usedCard = {};
  var rows = bankGroups().map(function(g){
    var accIds = g.acc ? [g.acc.id] : [], cardIds = g.cards.map(function(c){ return c.id; });
    accIds.forEach(function(id){ usedAcc[id] = true; }); cardIds.forEach(function(id){ usedCard[id] = true; });
    var debit = money(sum(tx.filter(function(t){ return t.paymentMethod === 'conta' && accIds.indexOf(t.accountId) >= 0; }), function(t){ return t.amount; }));
    var credit = money(sum(tx.filter(function(t){ return t.paymentMethod === 'cartao' && cardIds.indexOf(t.cardId) >= 0; }), function(t){ return t.amount; }));
    return {name: (g.acc || g.cards[0]).name, credit: credit, debit: debit, total: money(credit + debit), accIds: accIds, cardIds: cardIds};
  });
  var cash = money(sum(tx.filter(function(t){ return (t.paymentMethod === 'conta' || !t.paymentMethod) && !usedAcc[t.accountId]; }), function(t){ return t.amount; }));
  var vale = money(sum(tx.filter(function(t){ return t.paymentMethod === 'vale'; }), function(t){ return t.amount; }));
  return {rows: rows, cash: cash, vale: vale};
}
/* ---------- Gráficos do Início: mês escolhido (passado, atual ou futuro com previsão) ---------- */
export var DASH_MIN = -36, DASH_MAX = 12;
export function dashMonth(){ return monthBounds(State.dashOffset || 0); }
// R$ 1.234 -> "1,2 mil"; valores menores ficam inteiros. Para os eixos dos gráficos.
export function compactMoney(v){
  v = Math.round(Number(v) || 0);
  if (Math.abs(v) >= 1000000) return (v / 1000000).toFixed(1).replace('.', ',').replace(',0', '') + ' mi';
  if (Math.abs(v) >= 1000) return (v / 1000).toFixed(1).replace('.', ',').replace(',0', '') + ' mil';
  return String(v);
}
// O que se espera de um mês: o registrado mais, daqui para frente, as contas fixas ainda não lançadas
// e as previsões de entrada ainda não recebidas. Meses passados são só o registrado.
export function monthProjection(key){
  return MonthSummary.monthProjection({key: key, curKey: monthBounds(0).key, totals: monthTotals(key),
    billOccurrences: MonthSummary.projectionBills(key, billMonth, State.cards, todayKey()), forecastOccurrences: forecastOccurrences(key)});
}
// Gastos por categoria do mês, com as contas fixas previstas.
export function projectCats(key, all){
  var out = Object.assign({}, expenseCategoryTotals(key, all));
  monthProjection(key).bills.forEach(function(o){ out[o.b.category] = money((out[o.b.category] || 0) + o.amount); });
  return out;
}
